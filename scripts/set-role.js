// Aufruf: npm run admin -- <Spielername> [admin|user]
import { db } from '../server/db.js';
const [name, role = 'admin'] = process.argv.slice(2);
if (!name || !['admin', 'user'].includes(role)) { console.error('Aufruf: npm run admin -- <Spielername> [admin|user]'); process.exit(1); }
const r = db.run('UPDATE users SET role=? WHERE username=?', role, name);
console.log(r.changes ? `${name} hat jetzt die Rolle "${role}".` : `Das Konto "${name}" gibt es nicht. Registriere es zuerst auf der Website.`);
db.close();
