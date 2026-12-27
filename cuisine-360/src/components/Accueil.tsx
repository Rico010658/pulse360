'use client';
import { useMemo, useState } from 'react';
import type { Recette } from '../lib/types';
import { saisonDuMois } from '../lib/types';
import { actif, melanger } from '../lib/recherche';
import { avisSecurite, analyserFrigo, jour } from '../lib/frigo';
import { idRepas } from '../lib/menus';
import { nomIng } from '../lib/ingredients';
import { aller } from '../client/router';
import { majPrefs, parId, tousAppareils, useDocs, useEtat, usePrefs, useRecettes } from '../client/store';
import { minutes } from '../client/affichage';
import { Bouton, BoutonRond, Carte, Icone, Section, Ligne, Visuel, Appareils } from './ui';
import { portionsPour, useCompatibles, usePortionsFoyer, useStock } from './hooks';

const Rang = ({ l }: { l: Recette[] }) => <div className="defile">{l.map((r) => <Carte key={r.id} r={r} large />)}</div>;
const Tout = ({ q }: { q: string }) => <a href={`#/recettes?${q}`} className="flex min-h-11 items-center font-semibold text-vert">Tout voir</a>;

export default function Accueil() {
  const l = useCompatibles(), tout = useRecettes(), p = usePrefs(), e = useEtat(), stock = useStock(), foyer = usePortionsFoyer(), [v, set] = useState('');
  const vus = useDocs('vu'), hist = useDocs('historique'), notes = useDocs('note'), fav = useDocs('favori'), repas = useDocs('repas');
  const auj = jour(new Date()), h = new Date().getHours(), saison = saisonDuMois(new Date().getMonth() + 1), moment = h < 15 ? 'midi' : 'soir';
  const plats = useMemo(() => l.filter((r) => r.repas.includes('Dîner') && r.unitePortions === 'personnes' && ['via', 'poi', 'pla', 'pat', 'sou'].includes(r.categories[0]) && (!r.saisons.length || r.saisons.includes(saison))), [l, saison]);
  const jourS = useMemo(() => melanger(plats, auj + moment).slice(0, 6), [plats, auj, moment]);
  const rapides = useMemo(() => melanger(l.filter((r) => actif(r) <= 25 && !r.repos && !['sau', 'ape'].includes(r.categories[0])), auj + 'r').slice(0, 10), [l, auj]);
  const recentes = useMemo(() => { const d = [...l].sort((a, b) => (a.ajoutLe < b.ajoutLe ? 1 : -1)), n = d.filter((r) => r.ajoutLe === d[0]?.ajoutLe); return n.length > 10 ? melanger(n, auj.slice(0, 7) + 'n').slice(0, 10) : d.slice(0, 10); }, [l, auj]);
  const populaires = useMemo(() => {
    const s: Record<string, number> = {}; for (const f of fav) s[f.recette] = (s[f.recette] ?? 0) + 3; for (const x of hist) s[x.recette] = (s[x.recette] ?? 0) + 2; for (const n of notes) if (n.note) s[n.recette] = (s[n.recette] ?? 0) + n.note - 2;
    return Object.entries(s).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([i]) => tout.find((r) => r.id === i)).filter((r): r is Recette => !!r).slice(0, 10);
  }, [fav, hist, notes, tout]);
  const vues = [...vus].sort((a, b) => b.quand - a.quand).map((x) => tout.find((r) => r.id === x.recette)).filter((r): r is Recette => !!r).slice(0, 10);
  const urgents = stock.filter((s) => avisSecurite(s, auj).niveau === 'vite');
  const anti = useMemo(() => (urgents.length ? analyserFrigo(l, stock, { auj, portions: foyer }).filter((x) => x.urgents).slice(0, 8).map((x) => x.recette) : melanger(l.filter((r) => r.categories.includes('anti')), auj + 'a').slice(0, 10)), [urgents.length, l, stock, auj, foyer]);
  const prevu = repas.find((r) => r.id === idRepas(auj, moment)), rp = prevu && parId(prevu.recette), une = rp ?? jourS[0];
  return <>
    <header className="flex items-center justify-between gap-2 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+1rem)]"><div><p className="font-titre font-bold text-vert">Cuisine 360</p><h1 className="text-[1.7rem]">Qu’est-ce qu’on mange ?</h1></div><div className="flex"><a href="#/planning" aria-label="Planning des repas" className="grid size-12 place-items-center"><Icone n="calendrier" /></a><a href="#/reglages" aria-label="Réglages" className="-mr-2 grid size-12 place-items-center"><Icone n="reglages" /></a></div></header>
    <form role="search" className="px-4" onSubmit={(x) => { x.preventDefault(); aller('/recettes?q=' + encodeURIComponent(v)); }}><label className="flex min-h-14 items-center gap-3 rounded-2xl bg-carte px-4"><Icone n="recherche" /><input type="search" value={v} onChange={(x) => set(x.target.value)} placeholder="Une recette, un ingrédient…" aria-label="Rechercher une recette ou un ingrédient" enterKeyHint="search" className="w-full bg-transparent text-lg outline-none placeholder:text-doux" /></label></form>
    {!p.accueilVu && <div className="mx-4 mt-4 rounded-3xl bg-vertdoux p-4"><h2 className="text-lg">Bienvenue !</h2><p className="mt-1">Vérifie tes appareils et la taille de ta famille : les suggestions et les portions en dépendent. Ajoute ensuite deux ou trois aliments dans « Mon frigo ».</p><div className="mt-3 flex flex-wrap gap-2"><Bouton s="plein" onClick={() => { void majPrefs({ accueilVu: true }); aller('/reglages'); }}>Régler mon foyer</Bouton><Bouton s="nu" onClick={() => void majPrefs({ accueilVu: true })}>Plus tard</Bouton></div></div>}
    {une && <section className="mt-5 px-4"><h2 className="mb-3 text-xl">{rp ? `Au menu ce ${moment}` : `Suggestion pour ce ${moment}`}</h2>
      <div className="relative overflow-hidden rounded-3xl bg-carte sm:flex"><a href={`#/r/${une.id}`} className="block sm:w-1/2" tabIndex={-1} aria-hidden><Visuel r={une} grand className="aspect-[16/10] sm:h-full" /></a><div className="flex-1 p-4 sm:self-center"><h3 className="text-2xl"><a href={`#/r/${une.id}`}>{une.titre}</a></h3><p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-doux"><span>{minutes(actif(une))}</span><Appareils l={une.appareils} noms /></p><div className="mt-4 flex gap-2"><Bouton s="plein" className="flex-1" href={`#/cuisine/${une.id}?p=${prevu?.portions ?? portionsPour(une, foyer)}`}>Cuisiner</Bouton><Bouton href={`#/r/${une.id}`} className="flex-1">Voir la recette</Bouton></div></div></div></section>}
    <Section t="Mes appareils"><div className="defile">{tousAppareils().filter((a) => p.appareils.includes(a.id) || a.perso).map((a) => <a key={a.id} href={`#/recettes?app=${encodeURIComponent(a.id)}`} className="flex w-28 flex-col items-center gap-2 rounded-3xl bg-carte px-2 py-4 text-center text-[.92rem] font-semibold leading-tight"><span className="text-vert"><Icone n={['tm', 'ck', 'nj', 'yt', 'pp'].includes(a.id) ? a.id : 'autre'} t={40} /></span>{a.court}</a>)}</div></Section>
    <Section t={urgents.length ? 'À utiliser vite' : 'Anti-gaspillage'} lien={<a href={urgents.length ? '#/frigo/idees' : '#/frigo/restes'} className="flex min-h-11 items-center font-semibold text-vert">{urgents.length ? 'Toutes les idées' : 'J’ai des restes'}</a>}>
      {urgents.length > 0 && <p className="-mt-2 mb-3 px-4 text-doux">Pour ne pas perdre : {urgents.slice(0, 4).map((s) => nomIng({ id: s.ing, nom: s.nom }).toLowerCase()).join(', ')}</p>}{anti.length > 0 && <Rang l={anti} />}</Section>
    <Section t="Prêtes en 25 minutes" lien={<Tout q="act=25" />}><Rang l={rapides} /></Section>
    <Section t="Autres idées du jour"><Rang l={jourS.filter((r) => r.id !== une?.id)} /></Section>
    <Section t="Nouveautés" lien={<Tout q="tri=recent" />}><Rang l={recentes} /></Section>
    {vues.length > 0 && <Section t="Vues récemment"><div className="grid gap-2 px-4 sm:grid-cols-2">{vues.slice(0, 4).map((r) => <Ligne key={r.id} r={r} />)}</div></Section>}
    <Section t="Populaires à la maison">{populaires.length ? <Rang l={populaires} /> : <p className="px-4 text-doux">Tes recettes favorites, bien notées ou souvent cuisinées apparaîtront ici.</p>}</Section>
    <p className="mt-8 px-4 text-center text-sm text-doux">{e.recettes.length} recettes disponibles, même hors ligne</p></>;
}
