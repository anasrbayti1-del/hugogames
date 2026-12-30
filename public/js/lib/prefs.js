// Einstellungen, die nur dieses Gerät betreffen. Sie bleiben im Browser und gehen nie an den Server.
const def = { theme: 'system', sound: true, motion: 'system', three: true };
let p = { ...def }; try { p = { ...def, ...JSON.parse(localStorage.getItem('hugo-prefs') || '{}') }; } catch { /* Speicher gesperrt */ }
const media = matchMedia('(prefers-reduced-motion: reduce)');
export const prefs = () => p;
export const calm = () => p.motion === 'less' || (p.motion === 'system' && media.matches);
export function applyPrefs() { const r = document.documentElement; if (p.theme === 'system') delete r.dataset.theme; else r.dataset.theme = p.theme; r.classList.toggle('calm', calm()); }
export function setPref(k, v) { p[k] = v; try { localStorage.setItem('hugo-prefs', JSON.stringify(p)); } catch { /* Speicher gesperrt */ } applyPrefs(); }
media.addEventListener('change', applyPrefs);
