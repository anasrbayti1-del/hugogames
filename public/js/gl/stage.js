// Kleiner WebGL2-Renderer: ein Licht mit weichem Schatten, Glanz wie lackiertes Holz und Kunststoff, transparenter Hintergrund.
import { add, chain, look, mul, norm, ortho, persp, sub } from './math.js';

const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in vec2 u;
uniform mat4 M,VP,LP; out vec3 vP,vN,vC; out vec2 vU; out vec4 vL;
void main(){ vec4 w=M*vec4(p,1.); vP=w.xyz; vN=mat3(M)*n; vC=c; vU=u; vL=LP*w; gl_Position=VP*w; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vP,vN,vC; in vec2 vU; in vec4 vL; out vec4 o;
uniform vec3 color,eye,sun; uniform float gloss,alpha,texel,catcher; uniform sampler2D tex; uniform sampler2DShadow sh;
float shade(float ndl){ vec3 q=vL.xyz/vL.w*.5+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.) return 1.; q.z-=.0012+.004*(1.-ndl); float s=0.;
  for(int x=-2;x<=2;x++) for(int y=-2;y<=2;y++) s+=texture(sh,vec3(q.xy+vec2(x,y)*texel*1.3,q.z)); return s/25.; }
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(eye-vP);
  float ndl=max(dot(N,sun),0.), s=shade(ndl);
  if(catcher>0.){ o=vec4(0.02,0.03,0.12,1.)*(1.-s)*catcher; return; }
  vec4 t=texture(tex,vU); vec3 b=color*vC*pow(t.rgb,vec3(2.2));
  vec3 R=reflect(-V,N); float fr=.04+.96*pow(1.-max(dot(N,V),0.),5.);
  float soft=smoothstep(.45,.62,R.y)*smoothstep(1.02,.8,R.y)*smoothstep(-.9,.1,R.x)*.9;
  vec3 env=mix(vec3(.30,.34,.55),vec3(1.05),smoothstep(-.3,.8,R.y))+soft*2.2;
  vec3 hemi=mix(vec3(.30,.31,.46),vec3(.80,.84,.98),N.y*.5+.5);
  vec3 H=normalize(sun+V); float sp=pow(max(dot(N,H),0.),70.)*1.1;
  vec3 c=b*(hemi*.62+vec3(1.,.95,.87)*ndl*s*1.12)+(env*fr*1.1+sp*s)*gloss;
  c=c/(1.+max(max(c.r,c.g),c.b)*.12); o=vec4(pow(c,vec3(1./2.2)),1.)*alpha; }`;
const VD = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 M; void main(){ gl_Position=M*vec4(p,1.); }`;
const FD = `#version 300 es
precision mediump float; void main(){}`;
const SIZE = 1536;
const cache = new Map();
export const rgb = (h) => cache.get(h) ?? (cache.set(h, [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2)), cache.get(h));

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'low-power' }));
    if (!gl) throw new Error('WebGL2 fehlt');
    this.main = this.program(VS, FS); this.depth = this.program(VD, FD);
    this.meshes = new Map(); this.textures = new Map();
    this.white = this.upload(new Uint8Array([255, 255, 255, 255]));
    this.map = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.map); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIZE, SIZE);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.map, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.plane = { p: [-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], i: [0, 1, 2, 0, 2, 3] };
  }
  program(v, f) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Shader: ' + (gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join()));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  /** Lädt Geometrie {p,n,c?,u?,i?} einmalig auf die Grafikkarte. */
  mesh(g) {
    let m = this.meshes.get(g); if (m) return m;
    const gl = this.gl, vao = gl.createVertexArray(), n = g.p.length / 3, bufs = []; gl.bindVertexArray(vao);
    const put = (loc, d, size, fallback) => { if (!d) { gl.vertexAttrib3f(loc, ...fallback); return; } const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d instanceof Float32Array ? d : new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); };
    put(0, g.p, 3); put(1, g.n, 3); put(2, g.c, 3, [1, 1, 1]); put(3, g.u, 2, [0.5, 0.5, 0]);
    const idx = g.i ?? Uint32Array.from({ length: n }, (_, i) => i), e = gl.createBuffer(); bufs.push(e); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx instanceof Uint32Array ? idx : new Uint32Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null); m = { vao, count: idx.length, bufs, colored: !!g.c, mapped: !!g.u }; this.meshes.set(g, m); return m;
  }
  drop(g) { const m = this.meshes.get(g); if (!m) return; m.bufs.forEach((b) => this.gl.deleteBuffer(b)); this.gl.deleteVertexArray(m.vao); this.meshes.delete(g); }
  upload(src) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (src instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    return t;
  }
  texture(src) { if (!src) return this.white; let t = this.textures.get(src); if (!t) this.textures.set(src, (t = this.upload(src))); return t; }
  size(w, h, dpr = Math.min(devicePixelRatio || 1, 2)) { const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr)); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; } }
  /** scene: { eye, at, fov, items:[{ g, m, color, gloss, tex, alpha }], ground:{ y, dark }, range, sun, shift } */
  render(s) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height, sun = norm(s.sun ?? [-0.5, 0.95, 0.72]), range = s.range ?? 6;
    const lp = mul(ortho(range, 0.1, range * 6), look(add(s.at, sun, range * 3), s.at)), proj = persp(s.fov, W / H, 0.1, 200);
    if (s.shift) { proj[8] += s.shift[0]; proj[9] += s.shift[1]; }
    this.vp = mul(proj, look(s.eye, s.at)); this.last = s; this.proj = proj;
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, SIZE, SIZE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.depth.p);
    for (const it of s.items) { if (it.flat || it.alpha < 0.5) continue; const m = this.mesh(it.g); gl.bindVertexArray(m.vao); gl.uniformMatrix4fv(this.depth.u.M, false, mul(lp, it.m)); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = this.main.u; gl.useProgram(this.main.p); gl.uniformMatrix4fv(u.VP, false, this.vp); gl.uniformMatrix4fv(u.LP, false, lp); gl.uniform3fv(u.eye, s.eye); gl.uniform3fv(u.sun, sun); gl.uniform1f(u.texel, 1 / SIZE);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.map); gl.uniform1i(u.sh, 1); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.tex, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const draw = (it) => { const m = this.mesh(it.g); gl.bindVertexArray(m.vao); if (!m.colored) gl.vertexAttrib3f(2, 1, 1, 1); if (!m.mapped) gl.vertexAttrib2f(3, 0.5, 0.5); gl.uniformMatrix4fv(u.M, false, it.m); gl.uniform3fv(u.color, rgb(it.color ?? '#ffffff')); gl.uniform1f(u.gloss, it.gloss ?? 0.8); gl.uniform1f(u.alpha, it.alpha ?? 1); gl.uniform1f(u.catcher, it.catcher ?? 0); gl.bindTexture(gl.TEXTURE_2D, this.texture(it.tex)); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); };
    for (const it of s.items) if ((it.alpha ?? 1) === 1) draw(it);
    if (s.ground) { gl.depthMask(false); draw({ g: this.plane, m: chain([60, 0, 0, 0, 0, 1, 0, 0, 0, 0, 60, 0, s.at[0], s.ground.y ?? 0, s.at[2], 1]), catcher: s.ground.dark ?? 0.35 }); }
    gl.depthMask(false); for (const it of s.items) if ((it.alpha ?? 1) < 1) draw(it); gl.depthMask(true); gl.bindVertexArray(null);
  }
  /** Sehstrahl durch einen Bildpunkt (clientX/clientY) */
  ray(cx, cy) {
    const r = this.canvas.getBoundingClientRect(), s = this.last, x = ((cx - r.left) / r.width) * 2 - 1, y = 1 - ((cy - r.top) / r.height) * 2, p = this.proj;
    const f = norm(sub(s.at, s.eye)), rt = norm([-f[2], 0, f[0]]), up = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];
    return { from: s.eye, dir: norm(add(add(f, rt, (x + p[8]) / p[0]), up, (y + p[9]) / p[5])) };
  }
  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); this.meshes.clear(); this.textures.clear(); }
}
export function tryStage(canvas) { try { return new Stage(canvas); } catch (e) { console.warn('3D ist nicht verfügbar:', e.message); return null; } }
