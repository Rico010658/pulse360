'use client';
import type { Recette } from '../lib/types';
import { DIFFICULTES, ORIGINES } from '../lib/types';
import { echelle, formater, texteEtape } from '../lib/quantites';
import { nomIng } from '../lib/ingredients';
import { dateFr, minutes, resumeReglage } from './affichage';
import { nomAppareil } from './store';

export async function telecharger(nom: string, contenu: Blob) {
  const f = new File([contenu], nom, { type: contenu.type });
  if (navigator.canShare?.({ files: [f] }) && /iPhone|iPad|Android/.test(navigator.userAgent)) { try { await navigator.share({ files: [f], title: nom }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  const u = URL.createObjectURL(contenu), a = document.createElement('a'); a.href = u; a.download = nom; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30_000);
}
export async function partagerTexte(titre: string, text: string, url?: string): Promise<'partage' | 'copie' | 'annule'> {
  if (navigator.share) { try { await navigator.share({ title: titre, text, ...(url ? { url } : {}) }); return 'partage'; } catch (e) { if ((e as Error).name === 'AbortError') return 'annule'; } }
  await navigator.clipboard.writeText(text + (url ? '\n' + url : '')); return 'copie';
}
export function recetteTexte(r: Recette, portions: number) {
  const f = portions / r.portions;
  return `${r.titre}\n${portions} ${r.unitePortions} · ${minutes(r.prep)} de préparation · ${minutes(r.cuisson)} de cuisson\n\nIngrédients\n${r.ingredients.map((l) => echelle(l, f)).map((l) => `• ${formater(l.q, l.u)} ${nomIng(l)}`.replace('•  ', '• ')).join('\n')}\n\nPréparation\n${r.etapes.map((e, i) => `${i + 1}. ${texteEtape(e.texte, f)}${e.reglages.map((x) => `\n   → ${resumeReglage(x, f)}`).join('')}`).join('\n')}`;
}
export const partagerRecette = (r: Recette, portions: number) => partagerTexte(r.titre, recetteTexte(r, portions), r.origine === 'perso' ? undefined : `${location.origin}/#/r/${r.id}`);

export async function exporterPdf(r: Recette, portions: number, note?: string) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const d = await PDFDocument.create(), n = await d.embedFont(StandardFonts.Helvetica), g = await d.embedFont(StandardFonts.HelveticaBold);
  d.setTitle(r.titre); d.setCreator('Cuisine 360');
  const dispo = new Set(n.getCharacterSet()), net = (t: string) => [...t.replace(/\u202f|\u00a0/g, ' ').replace(/→/g, '>')].filter((c) => dispo.has(c.codePointAt(0)!)).join('');
  const f = portions / r.portions, L = 595, H = 842, M = 48, vert = rgb(0.09, 0.42, 0.27), noir = rgb(0.1, 0.12, 0.11), gris = rgb(0.4, 0.43, 0.41);
  let p = d.addPage([L, H]), y = H - M;
  const place = (h: number) => { if (y - h < M) { p = d.addPage([L, H]); y = H - M; } };
  const ecrire = (t: string, o: { t?: number; gras?: boolean; c?: typeof noir; x?: number; apres?: number } = {}) => {
    const taille = o.t ?? 11, pol = o.gras ? g : n, x = M + (o.x ?? 0), larg = L - M - x; let ligne = '';
    const sortir = () => { place(taille * 1.4); y -= taille * 1.4; p.drawText(ligne, { x, y, size: taille, font: pol, color: o.c ?? noir }); ligne = ''; };
    for (const mot of net(t).split(' ')) { const e = ligne ? ligne + ' ' + mot : mot; if (pol.widthOfTextAtSize(e, taille) > larg && ligne) { sortir(); ligne = mot; } else ligne = e; }
    if (ligne) sortir(); y -= o.apres ?? 0;
  };
  const titre = (t: string) => { place(44); y -= 10; ecrire(t, { t: 14, gras: true, c: vert, apres: 3 }); };
  ecrire(r.titre, { t: 22, gras: true, apres: 4 });
  ecrire(`${portions} ${r.unitePortions}  |  Préparation ${minutes(r.prep)}  |  Cuisson ${minutes(r.cuisson)}${r.repos ? `  |  Repos ${minutes(r.repos)}` : ''}  |  ${DIFFICULTES[r.difficulte]}`, { c: gris });
  ecrire(`Appareils : ${r.appareils.map(nomAppareil).join(', ') || 'aucun'}`, { c: gris });
  titre('Ingrédients'); r.ingredients.map((l) => echelle(l, f)).forEach((l) => ecrire(`•  ${formater(l.q, l.u)} ${nomIng(l)}`.replace('•   ', '•  ')));
  if (r.accessoires.length) { titre('Accessoires'); ecrire(r.accessoires.join(', ')); }
  titre('Préparation'); r.etapes.forEach((e, i) => { ecrire(`${i + 1}.  ${texteEtape(e.texte, f)}`); e.reglages.forEach((x) => ecrire(resumeReglage(x, f), { x: 18, t: 10, gras: true, c: vert })); y -= 4; });
  if (r.conseils.length) { titre('Conseils'); r.conseils.forEach((c) => ecrire(c)); }
  titre('Conservation'); ecrire(r.conservation);
  if (r.variantes.length) { titre('Variantes'); r.variantes.forEach((c) => ecrire(c)); }
  titre('Allergènes'); ecrire(r.allergenes.length ? r.allergenes.join(', ') + '. Vérifie toujours les étiquettes.' : 'Aucun allergène identifié. Vérifie toujours les étiquettes.');
  if (note) { titre('Mes notes'); ecrire(note); }
  y -= 8; ecrire(`Cuisine 360 | ${ORIGINES[r.origine].nom} | ${r.source} | ajoutée le ${dateFr(r.ajoutLe)}${r.photo?.auteur ? ` | Photo : ${r.photo.auteur}, ${r.photo.licence ?? ''}` : ''}`, { t: 8, c: gris });
  await telecharger(`${r.id}.pdf`, new Blob([(await d.save()) as BlobPart], { type: 'application/pdf' }));
}

/** Réduit une photo avant stockage ou envoi. */
export async function reduireImage(f: Blob, max = 1200, q = 0.82): Promise<string> {
  const u = URL.createObjectURL(f);
  try {
    const i = new Image(); i.src = u; await i.decode();
    const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q);
  } finally { URL.revokeObjectURL(u); }
}
