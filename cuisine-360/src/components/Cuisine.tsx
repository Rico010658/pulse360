'use client';
import { maj } from '../lib/texte';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Recette, Reglage } from '../lib/types';
import { alertesPortions, echelle, formater, texteEtape } from '../lib/quantites';
import { nomIng } from '../lib/ingredients';
import { consommer } from '../lib/frigo';
import { secondes } from '../lib/analyse';
import { resumeReglage, secondesTexte } from '../client/affichage';
import { lancer, preparerSon, useMinuteurs } from '../client/minuteurs';
import { aller, retour } from '../client/router';
import { ecrire, ecrirePlusieurs, lire, majPrefs, parId, supprimer, uid, useDocs, usePrefs } from '../client/store';
import { Alerte, Bouton, BoutonRond, Etoiles, Icone, Vide, dire } from './ui';
import { CarteReglage, quantiteEtape } from './Fiche';
import { portionsPour, usePortionsFoyer } from './hooks';

/** Écran allumé : le verrou saute quand l'application passe en arrière-plan, il est repris au retour. */
function useEcranAllume() {
  const [ok, set] = useState(true);
  useEffect(() => {
    let v: WakeLockSentinel | null = null, fini = false;
    const prendre = async () => { if (document.visibilityState !== 'visible') return; try { const x = await navigator.wakeLock.request('screen'); if (fini) void x.release(); else { v = x; set(true); } } catch { set(false); } };
    void prendre(); const f = () => { if (!v || v.released) void prendre(); };
    document.addEventListener('visibilitychange', f); document.addEventListener('click', f);
    return () => { fini = true; document.removeEventListener('visibilitychange', f); document.removeEventListener('click', f); void v?.release(); };
  }, []);
  return ok;
}
const oral = (t: string) => t.replace(/c\. à s\./g, 'cuillères à soupe').replace(/c\. à c\./g, 'cuillères à café').replace(/(\d)\s*°C/g, '$1 degrés').replace(/(\d)\s*g\b/g, '$1 grammes').replace(/(\d)\s*ml\b/g, '$1 millilitres').replace(/(\d)\s*cl\b/g, '$1 centilitres').replace(/(\d)\s*h\b/g, '$1 heures').replace(/(\d)\s*min\b/g, '$1 minutes').replace(/(\d)\s*s\b/g, '$1 secondes').replace(/½/g, ' et demi').replace(/·/g, ',');
function parler(t: string, fin?: () => void) {
  if (!('speechSynthesis' in window)) return false; speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(oral(t)); u.lang = 'fr-FR'; u.rate = 0.95; const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith('fr')); if (v) u.voice = v; u.onend = () => fin?.(); u.onerror = () => fin?.(); speechSynthesis.speak(u); return true;
}

function BoutonMinuteur({ id, nom, s }: { id: string; nom: string; s: number }) {
  const m = useMinuteurs().find((x) => x.id === id);
  // En cours : le minuteur reste visible dans la barre du bas, sur toutes les étapes.
  if (m) return null;
  return <Bouton large ic="minuteur" onClick={() => lancer(id, nom, s)}>Lancer {nom} : {secondesTexte(s)}</Bouton>;
}
const COURT = (r: Reglage) => (r.app === 'tm' ? 'Thermomix' : r.app === 'ck' ? 'Cookeo' : r.app === 'nj' ? (r.tiroir === '1+2' ? 'air fryer' : `tiroir ${r.tiroir}`) : r.app === 'yt' ? 'yaourtière' : r.app === 'feu' ? 'cuisson' : r.app === 'autre' ? r.nom : 'minuteur');

function Fin({ r, portions }: { r: Recette; portions: number }) {
  const note = useDocs('note').find((n) => n.recette === r.id), stock = useDocs('stock'), usage = useMemo(() => consommer(r, portions, lire('stock')), []), [deduit, setD] = useState(false);
  const enreg = useRef(false);
  useEffect(() => { if (enreg.current) return; enreg.current = true; void ecrire('historique', 'h-' + uid(), { recette: r.id, titre: r.titre, quand: Date.now(), portions }); }, []);
  const nom = (x: (typeof usage)[number]) => { const av = stock.find((s) => s.id === x.id); return `${maj(nomIng({ id: x.ing, nom: x.nom }))} : ${x.q ? `il restera ${formater(x.q, x.u)}` : 'terminé'}${av && av.q !== x.q ? ` (${formater(av.q, av.u)} avant)` : ''}`; };
  return <div className="mx-auto w-full max-w-xl space-y-5 px-5 pt-6"><div className="text-center"><p className="text-6xl" aria-hidden>🎉</p><h1 className="mt-3 text-3xl">Bon appétit !</h1><p className="mt-1 text-doux">{r.titre} est ajoutée à ton historique.</p></div>
    <div className="carte text-center"><h2 className="text-lg">Ta note</h2><div className="flex justify-center"><Etoiles t={36} v={note?.note ?? 0} set={(n) => { const { id: _, ...x } = note ?? { id: '', recette: r.id }; void ecrire('note', 'n-' + r.id, { ...x, note: n }); }} /></div>{r.origine === 'ia' && <label className="mt-1 inline-flex min-h-12 items-center gap-3"><input type="checkbox" className="size-6 accent-vert" checked={!!note?.testee} onChange={(e) => { const { id: _, ...x } = note ?? { id: '', recette: r.id }; void ecrire('note', 'n-' + r.id, { ...x, testee: e.target.checked }); }} />Réglages validés : recette testée</label>}</div>
    {usage.length > 0 && <div className="carte"><h2 className="text-lg">Mettre à jour mon frigo</h2>{deduit ? <p className="mt-1 text-vert">C’est fait.</p> : <><ul className="my-2 list-disc pl-5">{usage.map((x) => <li key={x.id}>{nom(x)}</li>)}</ul><Bouton className="w-full" onClick={async () => { const m = usage.filter((x) => x.q); await ecrirePlusieurs('stock', m); await supprimer(...usage.filter((x) => !x.q).map((x) => x.id)); setD(true); dire('Frigo mis à jour'); }}>Déduire ces quantités</Bouton></>}</div>}
    <Bouton s="plein" large onClick={() => aller(`/r/${r.id}`)}>Terminer</Bouton></div>;
}

export default function Cuisine({ id, portions: p0 }: { id: string; portions: number }) {
  const r = parId(id), foyer = usePortionsFoyer(), portions = p0 || (r ? portionsPour(r, foyer) : 4), cle = `c360-etape-${id}`, prefs = usePrefs(), allume = useEcranAllume();
  const [n, setN] = useState(() => { const v = +(sessionStorage.getItem(cle) ?? 0); return r && v <= r.etapes.length ? v : 0; }), [lecture, setL] = useState(false), haut = useRef<HTMLDivElement>(null);
  const aVoix = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const f = r ? portions / r.portions : 1, e = r && n > 0 ? r.etapes[n - 1] : undefined, ings = r && e ? quantiteEtape(r, n - 1, f) : [];
  const texte = r && e ? `Étape ${n}. ${ings.length ? ings.map((x) => `${x.t} ${nomIng(x.l)}`).join(', ') + '. ' : ''}${texteEtape(e.texte, f)} ${e.reglages.map((x) => resumeReglage(x, f)).join('. ')}` : '';
  const lire1 = (t = texte) => { if (t && parler(t, () => setL(false))) setL(true); };
  const aVoulu = useRef(false);
  useEffect(() => { sessionStorage.setItem(cle, String(n)); haut.current?.scrollTo(0, 0); if (aVoulu.current && prefs.voixAuto && texte) lire1(); else if (aVoix) { speechSynthesis.cancel(); setL(false); } aVoulu.current = false; }, [n]);
  useEffect(() => () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); }, []);
  if (!r) return <Vide e="🍽️" t="Recette introuvable"><Bouton onClick={() => aller('/recettes')}>Voir les recettes</Bouton></Vide>;
  const total = r.etapes.length, fini = n > total, go = (x: number) => { preparerSon(); aVoulu.current = true; setN(x); };
  const minuteurs = e ? (e.reglages.filter((x) => secondes(x) >= 20).length > 1 && !e.reglages.some((x) => x.app === 'nj' && x.sync) ? e.reglages.filter((x) => secondes(x) >= 20).map((x, i) => ({ id: `${id}-${n}-${i}`, nom: COURT(x), s: secondes(x) })) : e.minuteur ? [{ id: `${id}-${n}`, nom: e.reglages.length === 1 ? COURT(e.reglages[0]) : 'minuteur', s: e.minuteur }] : []) : [];
  return <div className="fixed inset-0 z-10 flex flex-col bg-fond">
    <header className="flex items-center gap-1 px-2 pt-[calc(env(safe-area-inset-top)+.4rem)]"><BoutonRond n="croix" nom="Quitter le mode cuisine" onClick={retour} /><div className="min-w-0 flex-1 text-center"><p className="truncate font-titre font-bold">{r.titre}</p><p className="text-sm text-doux">{fini ? 'Terminé' : n ? `Étape ${n} sur ${total}` : `${portions} ${r.unitePortions}`}</p></div>{aVoix && n > 0 && !fini ? <BoutonRond n={lecture ? 'muet' : 'son'} nom={lecture ? 'Arrêter la lecture' : 'Lire l’étape à voix haute'} onClick={() => { if (lecture) { speechSynthesis.cancel(); setL(false); } else lire1(); }} className={lecture ? 'bg-vertdoux text-vert' : ''} /> : <span className="size-12" />}</header>
    <div className="mx-4 mt-1.5 flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(n, total)} aria-label="Avancement">{r.etapes.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < n ? 'bg-vert' : 'bg-trait'}`} />)}</div>
    <div ref={haut} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-44" aria-live="polite">
      {fini ? <Fin r={r} portions={portions} /> : n === 0 ? <div className="mx-auto max-w-xl space-y-4 px-5 pt-6"><h1 className="text-3xl">Avant de commencer</h1>{alertesPortions(r, portions).length > 0 && <Alerte>{alertesPortions(r, portions).map((a) => <p key={a}>{a}</p>)}</Alerte>}
        <div className="carte"><h2 className="mb-1 text-lg">Sors ces ingrédients</h2><ul>{r.ingredients.map((l) => { const x = echelle(l, f); return <li key={l.id} className="flex min-h-10 items-center justify-between gap-3 border-b border-trait text-[1.1rem] last:border-0"><span>{maj(nomIng(x))}</span><strong className="tabular-nums">{formater(x.q, x.u)}</strong></li>; })}</ul></div>
        {r.accessoires.length > 0 && <div className="carte"><h2 className="mb-1 text-lg">Et ce matériel</h2><p className="text-[1.1rem]">{r.accessoires.join(', ')}</p></div>}
        {aVoix && <label className="carte flex min-h-14 cursor-pointer items-center gap-3 text-[1.05rem]"><input type="checkbox" className="size-6 accent-vert" checked={prefs.voixAuto} onChange={(x) => void majPrefs({ voixAuto: x.target.checked })} />Lire chaque étape à voix haute</label>}
        <p className="text-doux">{allume ? 'L’écran restera allumé pendant la recette.' : 'Cet appareil ne permet pas de garder l’écran allumé : allonge le verrouillage automatique dans Réglages > Luminosité et affichage.'} Garde l’application à l’écran pour entendre les minuteurs.</p></div>
      : <div className="mx-auto max-w-xl space-y-5 px-5 pt-6">{ings.length > 0 && <ul className="flex flex-wrap gap-2" aria-label="Ingrédients de cette étape">{ings.map(({ l, t }) => <li key={l.id} className="rounded-2xl bg-carte px-3.5 py-2 text-[1.08rem]">{t && <strong className="tabular-nums">{t} </strong>}{nomIng(l)}</li>)}</ul>}
        <p className="font-titre text-[1.55rem] font-semibold leading-snug">{texteEtape(e!.texte, f)}</p>{e!.reglages.map((x, i) => <CarteReglage key={i} r={x} f={f} grand />)}{minuteurs.map((m) => <BoutonMinuteur key={m.id} {...m} />)}</div>}</div>
    {!fini && <footer className="absolute inset-x-0 bottom-0 border-t border-trait bg-carte px-3 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3"><div className="mx-auto flex max-w-xl gap-2"><Bouton s="neutre" className="min-h-14 flex-1" disabled={n === 0} onClick={() => go(n - 1)}>Étape précédente</Bouton><Bouton s="plein" className="min-h-14 flex-[1.4] text-lg" onClick={() => { if (n === total) sessionStorage.removeItem(cle); go(n + 1); }}>{n === 0 ? 'Commencer' : n === total ? 'C’est prêt' : 'Étape suivante'}</Bouton></div></footer>}
  </div>;
}
