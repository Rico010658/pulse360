// Copie la version compilée dans /nutri360, le dossier servi par GitHub Pages. Ne touche à rien d'autre.
import { cpSync, existsSync, rmSync, readdirSync } from 'node:fs';
const ici = new URL('../', import.meta.url).pathname, cible = ici + '../nutri360';
if (!existsSync(ici + 'dist/index.html') || !existsSync(ici + 'dist/sw.js')) { console.error('Lance d’abord « npm run build ».'); process.exit(1); }
if (existsSync(cible) && !existsSync(cible + '/sw.js') && readdirSync(cible).length) { console.error('Le dossier /nutri360 contient autre chose : publication annulée.'); process.exit(1); }
rmSync(cible, { recursive: true, force: true }); cpSync(ici + 'dist', cible, { recursive: true });
console.log('Publié dans /nutri360. Il reste à enregistrer (commit) et envoyer (push).');
