'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { demarrer, useDocs, useEtat } from '../client/store';
import { aller, useRoute } from '../client/router';
import { horloge, restaurerMinuteurs, resteDe, retirer, ajouter, pause, reprendre, useMinuteurs, useTic } from '../client/minuteurs';
import { Bouton, BoutonRond, Icone, Messages, Vide, dire } from './ui';
import Accueil from './Accueil';
import Recettes from './Recettes';
import Fiche from './Fiche';
import Cuisine from './Cuisine';
import Frigo from './Frigo';
import Favoris from './Favoris';
import Courses from './Courses';
import Planning from './Planning';
import Reglages from './Reglages';
import EditeurPage from './EditeurPage';

const NAV = [['', 'Accueil', 'accueil'], ['recettes', 'Recettes', 'recettes'], ['frigo', 'Mon frigo', 'frigo'], ['favoris', 'Favoris', 'coeur'], ['courses', 'Courses', 'courses']];
const PARENT: Record<string, string> = { r: 'recettes', editer: 'favoris', planning: 'courses', reglages: '' };

function Minuteurs({ bas }: { bas: boolean }) {
  const l = useMinuteurs(); useTic(l.some((m) => m.fin)); if (!l.length) return null;
  return <div className={`fixed inset-x-0 z-30 flex flex-col items-center gap-2 px-3 ${bas ? 'bottom-[calc(env(safe-area-inset-bottom)+5.6rem)]' : 'bottom-[calc(env(safe-area-inset-bottom)+4.9rem)]'}`} role="region" aria-label="Minuteurs">
    {l.map((m) => { const s = resteDe(m); return <div key={m.id} role={m.sonne ? 'alert' : undefined} className={`flex w-full max-w-lg items-center gap-1 rounded-2xl py-1 pl-4 pr-1 shadow-lg ${m.sonne ? 'animate-pulse bg-rouge text-fond' : 'bg-texte text-fond'}`}>
      <Icone n="minuteur" t={22} /><span className="min-w-0 flex-1 truncate px-1 text-[.95rem]">{m.sonne ? `Terminé : ${m.nom}` : m.nom}</span><strong className="text-xl tabular-nums">{horloge(s)}</strong>
      <button className="min-h-11 px-2 text-sm font-semibold" onClick={() => ajouter(m.id, 60)} aria-label="Ajouter une minute">+1 min</button>
      {!m.sonne && <button className="min-h-11 px-2 text-sm font-semibold" onClick={() => (m.fin ? pause(m.id) : reprendre(m.id))}>{m.fin ? 'Pause' : 'Reprendre'}</button>}
      <BoutonRond n="croix" nom={m.sonne ? 'Arrêter la sonnerie' : 'Supprimer le minuteur'} onClick={() => retirer(m.id)} className="!size-11" /></div>; })}</div>;
}

/** Service worker : hors ligne, et mise à jour appliquée hors du mode cuisine. */
function useServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return;
    let maj = false; const enCuisine = () => location.hash.startsWith('#/cuisine/') || location.hash.startsWith('#/editer');
    const dejaPilotee = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (dejaPilotee && maj) location.reload(); });
    navigator.serviceWorker.register('/sw.js').then((r) => {
      const pret = (w: ServiceWorker) => {
        if (!navigator.serviceWorker.controller) return;
        const appliquer = () => { maj = true; w.postMessage('appliquer'); };
        // Appliquée d'elle-même quand l'application passe en arrière-plan, ou sur demande.
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && !enCuisine()) appliquer(); });
        if (!enCuisine()) dire('Nouvelle version prête', { nom: 'Mettre à jour', f: appliquer }, 12_000);
      };
      if (r.waiting) pret(r.waiting);
      r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') pret(w); }); });
      const verif = () => { if (document.visibilityState === 'visible') void r.update().catch(() => {}); };
      document.addEventListener('visibilitychange', verif); setInterval(verif, 3_600_000);
      // L'export PDF doit fonctionner hors ligne : son module est mis en cache au repos.
      void navigator.serviceWorker.ready.then(() => setTimeout(() => void import('pdf-lib').catch(() => {}), 4000));
    }).catch(() => {});
  }, []);
}
const enLigne = () => useSyncExternalStore((f) => { addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f); }; }, () => navigator.onLine, () => true);

export default function App() {
  const [monte, setMonte] = useState(false), e = useEtat(), { morceaux, cle, q } = useRoute(), ligne = enLigne(), aCocher = useDocs('course').filter((c) => !c.coche).length;
  useServiceWorker();
  useEffect(() => { setMonte(true); restaurerMinuteurs(); void demarrer(); history.scrollRestoration = 'manual'; }, []);
  const pile = useRef<string[]>([]), pos = useRef(new Map<string, number>()), page = cle.split('?')[0];
  useEffect(() => { const f = () => pos.current.set(page, scrollY); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, [page]);
  useEffect(() => {
    if (!e.pret) return; const p = pile.current, retour = p.at(-2) === page; if (p.at(-1) === page) return;
    if (retour) p.pop(); else p.push(page); scrollTo(0, retour ? pos.current.get(page) ?? 0 : 0);
  }, [page, e.pret]);
  const [a = '', b = ''] = morceaux, onglet = PARENT[a] ?? a;
  if (!monte || !e.pret) return <div className="grid min-h-dvh place-items-center text-center"><div><img src="/icones/icone-192.png" alt="" width={96} height={96} className="mx-auto rounded-3xl" /><p className="mt-4 font-titre text-xl font-bold">Cuisine 360</p><p className="text-doux">Chargement des recettes…</p></div></div>;
  if (a === 'cuisine') return <><Cuisine key={b} id={b} portions={+(q.get('p') ?? 0)} /><Minuteurs bas={false} /><Messages /></>;
  return <div className="mx-auto min-h-dvh max-w-5xl pb-[calc(env(safe-area-inset-bottom)+7rem)]">
    {!ligne && <p className="sticky top-0 z-20 bg-safrandoux px-4 pb-1.5 pt-[calc(env(safe-area-inset-top)+.4rem)] text-center text-sm font-medium text-safran" role="status">Hors ligne : tes recettes et tes listes restent disponibles</p>}
    {e.erreur && <p className="bg-rougedoux px-4 py-2 text-center text-rouge" role="alert">{e.erreur}</p>}
    <main>{!e.recettes.length && a !== 'reglages' ? <Vide e="📡" t="Le catalogue n’a pas encore été téléchargé"><p>Connecte-toi une première fois à Internet, puis relance.</p><Bouton onClick={() => location.reload()}>Réessayer</Bouton></Vide>
      : a === '' ? <Accueil /> : a === 'recettes' ? <Recettes /> : a === 'r' ? <Fiche key={b} id={b} /> : a === 'frigo' ? <Frigo vue={b} /> : a === 'favoris' ? <Favoris vue={b} /> : a === 'courses' ? <Courses /> : a === 'planning' ? <Planning /> : a === 'reglages' ? <Reglages /> : a === 'editer' ? <EditeurPage key={b} id={b} />
      : <Vide e="🧭" t="Page introuvable"><Bouton onClick={() => aller('/')}>Retour à l’accueil</Bouton></Vide>}</main>
    <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-20 border-t border-trait bg-carte pb-[env(safe-area-inset-bottom)]"><ul className="mx-auto flex max-w-lg">{NAV.map(([k, n, i]) => { const x = onglet === k; return <li key={k} className="flex-1"><a href={'#/' + k} aria-current={x ? 'page' : undefined} className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-[.78rem] font-semibold ${x ? 'text-vert' : 'text-doux'}`}><span className={`grid h-8 w-14 place-items-center rounded-full ${x ? 'bg-vertdoux' : ''}`}><Icone n={i} /></span>{n}{k === 'courses' && aCocher > 0 && <span className="absolute right-[18%] top-1 min-w-5 rounded-full bg-vert px-1 text-center text-xs text-survert"><span className="sr-only">articles : </span>{aCocher}</span>}</a></li>; })}</ul></nav>
    <Minuteurs bas /><Messages /></div>;
}
