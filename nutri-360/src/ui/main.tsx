import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Coffre } from '../client/coffre';
import { store, useDonnees } from '../client/store';
import { Fournisseur, reglages } from './contexte';
import { Annonces, Ico, Texte, dire } from './base';
import { Accueil } from './Accueil'; import { Journal } from './Journal'; import { Courses, Planning, Recettes, Stock } from './Recettes'; import { Coach } from './Coach'; import { Progression } from './Progression'; import { Reglages } from './Reglages'; import { Sync } from './Sync'; import { Accueillir } from './Profil';
import { synchroAuto } from '../sync/moteur'; import { natif } from '../sync/sante';
import './style.css';

const ONGLETS: [string, string, string][] = [['accueil', 'Accueil', 'accueil'], ['journal', 'Journal', 'journal'], ['recettes', 'Recettes', 'recettes'], ['coach', 'Coach', 'coach'], ['progression', 'Progression', 'progres']];
const DANS: Record<string, string> = { planning: 'recettes', courses: 'recettes', stock: 'recettes', reglages: 'accueil', sync: 'accueil' };
const route = () => location.hash.replace(/^#\/?/, '').split('/');
function App() {
  const d = useDonnees(), [r, setR] = useState(route), theme = d.reglages.get('app')?.theme ?? 'auto', [maj, setMaj] = useState<ServiceWorker | null>(null), profil = d.profil.has('moi');
  useEffect(() => { const f = () => { setR(route()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; document.querySelectorAll('meta[name=theme-color]').forEach((m, i) => { m.setAttribute('content', theme === 'clair' || (theme === 'auto' && !i) ? '#f7f4f7' : '#161118'); }); }, [theme]);
  useEffect(() => {
    if (!profil) return; const f = () => { if (document.visibilityState === 'visible') void synchroAuto(); }; f(); document.addEventListener('visibilitychange', f); let fin = () => {};
    if (natif()) void import('@capacitor/app').then(({ App: A }) => A.addListener('appStateChange', (s) => { if (s.isActive) void synchroAuto(); })).then((h) => { fin = () => void h.remove(); }); return () => { document.removeEventListener('visibilitychange', f); fin(); };
  }, [profil]);
  useEffect(() => {
    if (!('serviceWorker' in navigator) || natif() || import.meta.env.DEV) return; let neuf = false; const voir = (s: ServiceWorkerRegistration) => { if (s.waiting && navigator.serviceWorker.controller) setMaj(s.waiting); };
    void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((s) => { voir(s); s.addEventListener('updatefound', () => s.installing?.addEventListener('statechange', () => voir(s))); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void s.update().catch(() => undefined); }); }).catch(() => undefined);
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (neuf) location.reload(); }); addEventListener('nutri-maj', () => { neuf = true; });
  }, []);
  if (!profil) return <><Accueillir /><Annonces /></>;
  const p = r[0] || 'accueil', actif = DANS[p] ?? p;
  return <Fournisseur><main key={p + (r[1] ?? '')}>{(store.erreur || store.illisibles > 0) && <p className="alerte"><Ico n="alerte" />{store.erreur || `${store.illisibles} enregistrement(s) illisible(s). Restaure une sauvegarde si des données manquent.`}</p>}{maj && <p className="note maj">Une nouvelle version est prête. <button className="lien" onClick={() => { dispatchEvent(new Event('nutri-maj')); maj.postMessage('activer'); }}>Mettre à jour</button></p>}
    {p === 'journal' ? <Journal /> : p === 'recettes' ? <Recettes /> : p === 'planning' ? <Planning /> : p === 'courses' ? <Courses /> : p === 'stock' ? <Stock /> : p === 'coach' ? <Coach /> : p === 'progression' ? <Progression /> : p === 'reglages' ? <Reglages page={r[1]} /> : p === 'sync' ? <Sync /> : <Accueil />}</main>
    <nav className="barre" aria-label="Rubriques">{ONGLETS.map(([k, n, i]) => <a key={k} href={`#/${k}`} aria-current={actif === k ? 'page' : undefined}><Ico n={i} /><span>{n}</span></a>)}</nav><Annonces /></Fournisseur>;
}
function Verrou({ c, ouvert }: { c: Coffre; ouvert: () => void }) {
  const [v, setV] = useState(''), [e, setE] = useState(''), [a, setA] = useState(false);
  return <main className="accueillir"><p className="marque">NUTRI <b>360</b></p><h1>Verrouillé</h1><form className="pile" onSubmit={async (x) => { x.preventDefault(); setA(true); if (await c.deverrouiller(v)) ouvert(); else { setE('Code incorrect.'); setV(''); setA(false); } }}><Texte libelle="Code" type="password" autoComplete="current-password" v={v} sur={setV} />{e && <p className="alerte" role="alert"><Ico n="alerte" />{e}</p>}<button className="btn plein" disabled={!v || a}>{a ? 'Ouverture…' : 'Ouvrir'}</button></form></main>;
}
const racine = createRoot(document.getElementById('app')!);
(async () => {
  try {
    const c = await Coffre.ouvrir(), lancer = async () => { await store.charger(c); racine.render(<StrictMode><App /></StrictMode>); }; if (c.ouvert) await lancer(); else racine.render(<Verrou c={c} ouvert={() => void lancer()} />);
  } catch (e) { racine.render(<main className="accueillir"><h1>Stockage indisponible</h1><p>NUTRI 360 a besoin du stockage local. Désactive la navigation privée, puis recharge la page.</p><p className="doux">{(e as Error)?.message}</p></main>); }
})();
export { dire, reglages };
