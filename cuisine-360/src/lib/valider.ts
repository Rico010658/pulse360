import type { Recette } from './types';
import { INDEX, enBase } from './ingredients';
import { racine } from './texte';

const PROG = ['Max Crisp', 'Air Fry', 'Roast', 'Bake', 'Reheat', 'Dehydrate'];
export const FILIERES = ['Spaghetti', 'Fettuccine', 'Penne', 'Lasagne'];

/** Contrôle la cohérence d'une recette et sa compatibilité avec les appareils. Liste vide = conforme. */
export function valider(r: Recette): string[] {
  const e: string[] = [];
  if (!r.titre || r.titre.length < 4) e.push('Titre manquant');
  if (r.ingredients.length < 2) e.push('Moins de deux ingrédients');
  if (r.etapes.length < 2) e.push('Moins de deux étapes');
  if (!r.categories.length) e.push('Catégorie manquante');
  if (!(r.portions >= 1 && r.portions <= 24)) e.push('Nombre de portions invalide');
  for (const l of r.ingredients) {
    if (l.q != null && !(l.q > 0)) e.push(`Quantité invalide : ${l.id}`);
    const b = enBase(l);
    if (l.q != null && l.u === '' && INDEX.has(l.id) && !INDEX.get(l.id)!.piece) e.push(`Unité manquante (g ou ml) : ${l.id}`);
    if (b != null && b / r.portions > 700) e.push(`Quantité improbable : ${l.id} (${Math.round(b / r.portions)} g par portion)`);
  }
  const ids = r.ingredients.map((l) => l.id);
  if (new Set(ids).size !== ids.length) e.push('Ingrédient en double');
  let masse = 0; const vus = new Set<string>();
  r.etapes.forEach((s, n) => {
    const p = `Étape ${n + 1} : `;
    if (!s.texte.trim()) e.push(p + 'texte vide');
    s.ing.forEach((id) => { if (!ids.includes(id)) e.push(p + `ingrédient absent de la liste (${id})`); vus.add(id); });
    for (const x of s.reglages) {
      if (x.app === 'tm') {
        if (!(x.sec > 0 && x.sec <= 99 * 60)) e.push(p + 'durée Thermomix hors plage (99 min maximum)');
        if (!x.petrin && !x.turbo && !(x.vitesse >= 0.5 && x.vitesse <= 10)) e.push(p + 'vitesse Thermomix hors plage');
        if (x.temp != null && !(x.temp === 37 || (x.temp >= 40 && x.temp <= 115 && x.temp % 5 === 0))) e.push(p + 'température TM5 impossible (37 °C, puis 40 à 115 °C de 5 en 5, ou Varoma)');
        if (((x.temp ?? 0) > 60 || x.varoma) && x.vitesse > 6) e.push(p + 'vitesse limitée à 6 au-dessus de 60 °C');
        if (x.petrin && (x.temp ?? 0) > 37) e.push(p + 'le pétrin du TM5 ne chauffe pas au-delà de 37 °C');
        if (x.fouet && x.vitesse > 4) e.push(p + 'fouet limité à la vitesse 4');
        if (x.varoma) {
          const liq = r.ingredients.filter((l) => INDEX.get(l.id)?.liquide).reduce((t, l) => t + (enBase(l) ?? 0), 0);
          const besoin = Math.max(250, (x.sec / 60 / 30) * 500);
          if (liq < besoin * 0.95) e.push(p + `Varoma : ${Math.round(besoin)} ml de liquide nécessaires, ${Math.round(liq)} prévus`);
        }
      }
      if (x.app === 'ck') {
        if (!(x.min > 0 && x.min <= 120)) e.push(p + 'durée Cookeo hors plage');
        if ((x.mode === 'pression' || x.mode === 'vapeur') && !((x.liquide ?? 0) >= 200)) e.push(p + `Cookeo : au moins 200 ml de liquide avant la pression (${Math.round(x.liquide ?? 0)} prévus)`);
      }
      if (x.app === 'nj') {
        if (!PROG.includes(x.programme)) e.push(p + 'programme Ninja inconnu');
        const [mn, mx] = x.programme === 'Dehydrate' ? [40, 90] : [70, 210];
        if (!(x.temp >= mn && x.temp <= mx)) e.push(p + `température Ninja hors plage (${mn}-${mx} °C)`);
        if (!(x.min > 0 && x.min <= (x.programme === 'Dehydrate' ? 720 : 90))) e.push(p + 'durée Ninja hors plage');
        if (x.retourner != null && x.retourner >= x.min) e.push(p + 'retournement prévu après la fin de cuisson');
      }
      if (x.app === 'yt') {
        const [mn, mx] = x.programme === 'Yaourts Express' ? [4, 5] : x.programme === 'Yaourts' ? [6, 12] : [6, 24];
        if (!(x.heures >= mn && x.heures <= mx)) e.push(p + `${x.programme} : fermentation hors plage (${mn} à ${mx} h)`);
      }
      if (x.app === 'pp') {
        if (!FILIERES.includes(x.filiere)) e.push(p + 'filière non fournie avec la HR2375');
        if (x.farine < 200 || x.farine > 500) e.push(p + `farine hors capacité HR2375 (200 à 500 g) : ${x.farine} g`);
        const q = x.liquide / x.farine;
        if (q < 0.32 || q > 0.5) e.push(p + `rapport liquide/farine inadapté (${Math.round(q * 100)} %)`);
      }
    }
  });
  for (const l of r.ingredients) if (!vus.has(l.id) && !['sel', 'poivre'].includes(l.id)) e.push(`Ingrédient jamais utilisé dans les étapes : ${l.id}`);
  masse = r.ingredients.reduce((t, l) => t + (enBase(l) ?? 0), 0);
  if (r.appareils.length === 1 && r.appareils[0] === 'tm' && masse > 2300 && !r.etapes.some((s) => s.reglages.some((x) => x.app === 'tm' && x.varoma))) e.push(`Capacité du bol TM5 dépassée (${Math.round(masse)} g)`);
  if (r.appareils.includes('ck') && masse > 4000) e.push(`Capacité utile du Cookeo dépassée (${Math.round(masse)} g)`);
  return e;
}

/** Ressemblance entre deux recettes : titre et ingrédients principaux. 1 = identiques. */
export function similarite(a: Recette, b: Recette): number {
  const jac = (x: Set<string>, y: Set<string>) => { const i = [...x].filter((v) => y.has(v)).length; return i / (x.size + y.size - i || 1); };
  const mots = (t: string) => new Set(racine(t).split(' ').filter((m) => m.length > 2 && !['aux', 'avec', 'des', 'les', 'sauce', 'maison'].includes(m)));
  const ing = (r: Recette) => new Set(r.ingredients.filter((l) => !INDEX.get(l.id)?.placard).map((l) => l.id));
  const t = jac(mots(a.titre), mots(b.titre)), i = jac(ing(a), ing(b));
  const memesApp = a.appareils.join() === b.appareils.join() ? 1 : 0;
  return t === 1 && memesApp ? 1 : 0.5 * t + 0.4 * i + 0.1 * memesApp;
}
export const SEUIL_DOUBLON = 0.82;
export const doublonDe = (r: Recette, liste: Recette[]) => liste.find((x) => x.id !== r.id && similarite(r, x) >= SEUIL_DOUBLON);
