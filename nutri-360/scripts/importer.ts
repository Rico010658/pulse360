/** Reprend le catalogue de Cuisine 360 (recettes, ingrédients, photos libres de droits) dans NUTRI 360. */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
const R = new URL('..', import.meta.url).pathname, C = R + '../cuisine-360/';
const { recettes } = JSON.parse(readFileSync(C + 'public/data/catalogue.json', 'utf8'));
// Une recette par ligne : les différences restent lisibles dans l'historique Git.
writeFileSync(R + 'data/catalogue.json', '[\n' + recettes.map((r: { photo?: { source?: string } }) => { if (r.photo) delete r.photo.source; return JSON.stringify(r); }).join(',\n') + '\n]\n');
copyFileSync(C + 'data/ingredients.txt', R + 'data/ingredients.txt');
console.log(`${recettes.length} recettes importées`);
