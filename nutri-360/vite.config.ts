import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
/** Écrit sw.js après la compilation : liste exacte des fichiers, empreinte pour détecter une nouvelle version. */
function horsLigne(): Plugin {
  return { name: 'hors-ligne', apply: 'build', closeBundle: { sequential: true, async handler() {
    const { writeFileSync } = await import('node:fs'); const lister = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? lister(p) : [p]; });
    const l = lister('dist').map((p) => relative('dist', p).replaceAll('\\', '/')).filter((p) => p !== 'sw.js' && !p.startsWith('.')).sort(), h = createHash('sha256'); for (const f of l) h.update(f).update(readFileSync(join('dist', f)));
    // Photos, décodeur et modules facultatifs s'ajoutent après l'installation : le premier lancement reste léger.
    const plusTard = (f: string) => /^(photos|wasm)\//.test(f); const src = readFileSync('src/sw.js', 'utf8');
    writeFileSync('dist/sw.js', src.replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__SOCLE__', JSON.stringify(['./', ...l.filter((f) => !plusTard(f) && f !== 'index.html')])).replace('__SUITE__', JSON.stringify(l.filter(plusTard))));
  } } };
}
export default defineConfig({ base: './', plugins: [react(), horsLigne()], define: { __VERSION__: JSON.stringify(version) }, build: { target: ['safari16.4', 'es2022'], chunkSizeWarningLimit: 1200, sourcemap: false }, test: { include: ['tests/*.test.ts'] } } as Parameters<typeof defineConfig>[0]);
