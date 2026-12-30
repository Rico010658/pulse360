import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { nb } from '../lib/quantites';

const T: Record<string, string> = {
  accueil: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', journal: 'M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM6 3v18M10 8h5M10 12h5', recettes: 'M4 11h16a8 8 0 0 1-16 0zM8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4M8 21h8', coach: 'M4 5h16v11H9l-5 4z', progres: 'M4 19h16M4 15l5-5 4 3 7-8M15 5h5v5',
  plus: 'M12 5v14M5 12h14', moins: 'M5 12h14', fermer: 'M6 6l12 12M18 6 6 18', reglages: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5', scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 8v8M11 8v8M14 8v8M16.500 8v8', photo: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  etoile: 'm12 4 2.500 5.200 5.700.7-4.200 3.900 1.100 5.600L12 16.600 6.900 19.400 8 13.800 3.800 9.900l5.700-.7z', recherche: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4 4', eau: 'M12 3.500c3 4 6 7 6 10.500a6 6 0 0 1-12 0c0-3.500 3-6.500 6-10.500z', droite: 'm9 5 7 7-7 7', gauche: 'm15 5-7 7 7 7', coche: 'm5 12.500 4.500 4.500L19 7.500', poubelle: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', copier: 'M9 9h11v11H9zM15 9V4H4v11h5', synchro: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
  calendrier: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', panier: 'M4 9h16l-2 11H6zM8 9l3-6M16 9l-3-6', frigo: 'M6 3h12v18H6zM6 10h12M9 6v1.500M9 13v3', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.500v.1', alerte: 'M12 4 3 20h18zM12 10v4M12 17v.1', envoyer: 'M4 12 20 4l-5 16-3-7z', lune: 'M19 14.500A8 8 0 1 1 9.500 5a6.500 6.500 0 0 0 9.500 9.500z', coeur: 'M12 20S4 15 4 9.200A4.200 4.200 0 0 1 12 7.500a4.200 4.200 0 0 1 8 1.700C20 15 12 20 12 20z', partager: 'M12 15V4M8 7l4-4 4 4M5 12v8h14v-8', minuteur: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.500 2M10 2h4',
  marche: 'M13 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM12 8l-3 3v3M12 8l1 6 3 3 1 4M13 14l-3 3-2 4M13 9l3 3h2', course: 'M15 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM8 9l5-2 2 4 4 1M13 7l-3 6 4 3-1 5M10 13l-2 4H4', muscu: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12', velo: 'M6 20a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM18 20a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM6 16.500 10 9h5l3 7.500M10 9l4 7.500M13 6h3', hyrox: 'M4 18h11v-6H4zM15 15h5M20 7v11M8 9V5', autre: 'M3 12h4l3-7 4 14 3-7h4',
};
export const Ico = ({ n, plein }: { n: string; plein?: boolean }) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" fill={plein ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={T[n] ?? T.autre} /></svg>;

/** Nombre décimal tapé sur un clavier français : « 72,5 » comme « 72.5 ». */
export const lireNb = (s: string) => { const v = parseFloat(s.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return Number.isFinite(v) ? v : undefined; };
export function Nb({ v, sur, libelle, unite, min = 0, max = 99999, dec = 1, aide, requis }: { v?: number; sur: (n: number | undefined) => void; libelle: string; unite?: string; min?: number; max?: number; dec?: number; aide?: string; requis?: boolean }) {
  const [t, setT] = useState(v == null ? '' : nb(v, dec).replace(/[\u202f\u00a0\s]/g, '')), id = useId(), der = useRef(v);
  useEffect(() => { if (v !== der.current) { der.current = v; setT(v == null ? '' : nb(v, dec).replace(/[\u202f\u00a0\s]/g, '')); } }, [v, dec]);
  const n = lireNb(t), err = t !== '' && (n == null || n < min || n > max) ? `Entre ${nb(min, 1)} et ${nb(max, 1)}${unite ? ' ' + unite : ''}` : '';
  return <div className="champ"><label htmlFor={id}>{libelle}</label><span className="avec-unite"><input id={id} inputMode="decimal" autoComplete="off" value={t} required={requis} aria-invalid={!!err} aria-describedby={err || aide ? id + 'a' : undefined} onFocus={(e) => e.target.select()} onChange={(e) => { setT(e.target.value); const x = lireNb(e.target.value), ok = x != null && x >= min && x <= max ? x : undefined; der.current = ok; sur(ok); }} />{unite && <span>{unite}</span>}</span>{(err || aide) && <small id={id + 'a'} className={err ? 'err' : ''}>{err || aide}</small>}</div>;
}
export function Texte({ v, sur, libelle, type = 'text', aide, ...r }: { v: string; sur: (s: string) => void; libelle: string; type?: string; aide?: string; placeholder?: string; autoComplete?: string; inputMode?: 'numeric' | 'text' | 'url' | 'search'; max?: string; min?: string }) {
  const id = useId(); return <div className="champ"><label htmlFor={id}>{libelle}</label><input id={id} type={type} value={v} onChange={(e) => sur(e.target.value)} {...r} />{aide && <small>{aide}</small>}</div>;
}
export function Choix<V extends string>({ v, sur, options, libelle, detail }: { v: V; sur: (v: V) => void; options: [V, string, string?][]; libelle: string; detail?: boolean }) {
  const id = useId(); return <div className={detail ? 'choix-detail' : 'segment'} role="radiogroup" aria-label={libelle}>{options.map(([k, n, d]) => <label key={k} className={k === v ? 'actif' : ''}><input type="radio" name={id} checked={k === v} onChange={() => sur(k)} /><span>{n}{d && <small>{d}</small>}</span></label>)}</div>;
}
export const Coche = ({ v, sur, children, aide }: { v: boolean; sur: (b: boolean) => void; children: ReactNode; aide?: ReactNode }) => <label className="coche"><input type="checkbox" checked={v} onChange={(e) => sur(e.target.checked)} /><span>{children}{aide && <small>{aide}</small>}</span></label>;
export const Puces = ({ v, sur, options, libelle }: { v: string[]; sur: (v: string[]) => void; options: [string, string][]; libelle: string }) => <div className="puces" role="group" aria-label={libelle}>{options.map(([k, n]) => <button type="button" key={k} aria-pressed={v.includes(k)} onClick={() => sur(v.includes(k) ? v.filter((x) => x !== k) : [...v, k])}>{n}</button>)}</div>;

/** Feuille modale native : focus piégé, touche Échap et fond inerte gérés par le navigateur. */
export function Feuille({ titre, fermer, children, pied }: { titre: string; fermer: () => void; children: ReactNode; pied?: ReactNode }) {
  const d = useRef<HTMLDialogElement>(null), id = useId(), f = useRef(fermer); f.current = fermer;
  useEffect(() => { const x = d.current!; if (!x.open) x.showModal(); document.documentElement.classList.add('fige'); return () => { if (!document.querySelector('dialog[open] ~ dialog[open]')) { /* une autre feuille peut rester ouverte */ } setTimeout(() => { if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('fige'); }); }; }, []);
  return <dialog ref={d} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); f.current(); }} onClick={(e) => { if (e.target === d.current) f.current(); }}><div className="feuille"><header><h2 id={id}>{titre}</h2><button type="button" className="rond" onClick={fermer} aria-label="Fermer"><Ico n="fermer" /></button></header><div className="corps">{children}</div>{pied && <footer>{pied}</footer>}</div></dialog>;
}

let annoncer: ((m: string, annuler?: () => void) => void) | null = null;
export const dire = (m: string, annuler?: () => void) => annoncer?.(m, annuler);
export function Annonces() {
  const [m, setM] = useState<{ t: string; a?: () => void; k: number } | null>(null), r = useRef<HTMLDivElement>(null);
  useEffect(() => { let t = 0; annoncer = (x, a) => { setM({ t: x, a, k: Date.now() }); clearTimeout(t); t = window.setTimeout(() => setM(null), a ? 6000 : 3200); }; return () => { annoncer = null; clearTimeout(t); }; }, []);
  // Au-dessus des feuilles modales, qui occupent la couche supérieure du navigateur.
  useEffect(() => { const e = r.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null; if (!e?.showPopover) return; try { e.hidePopover!(); } catch { /* déjà masqué */ } if (m) try { e.showPopover(); } catch { /* sans effet */ } }, [m]);
  return <div ref={r} popover="manual" className="annonce" role="status">{m && <><span>{m.t}</span>{m.a && <button type="button" onClick={() => { m.a!(); setM(null); }}>Annuler</button>}</>}</div>;
}
export const Vide = ({ titre, children }: { titre: string; children?: ReactNode }) => <div className="vide"><p><strong>{titre}</strong></p>{children}</div>;
export const Jauge = ({ nom, v, max, u = 'g', c }: { nom: string; v: number; max: number; u?: string; c: string }) => <div className="jauge" role="meter" aria-label={nom} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={max} aria-valuetext={`${Math.round(v)} sur ${max} ${u}`}><div><span><i style={{ background: `var(--${c})` }} />{nom}</span><span><b>{nb(v)}</b> / {nb(max)} {u}</span></div><div className="piste"><i style={{ transform: `scaleX(${Math.min(1, v / Math.max(1, max))})`, background: `var(--${c})` }} /></div></div>;
/** Demande de confirmation avant un effacement. */
export function useConfirmer() { const [q, setQ] = useState<{ t: string; d: string; ok: string; f: () => void } | null>(null); const el = q && <Feuille titre={q.t} fermer={() => setQ(null)} pied={<><button className="btn" onClick={() => setQ(null)}>Annuler</button><button className="btn danger" onClick={() => { q.f(); setQ(null); }}>{q.ok}</button></>}><p>{q.d}</p></Feuille>; return [el, (t: string, d: string, ok: string, f: () => void) => setQ({ t, d, ok, f })] as const; }
export function telecharger(nom: string, contenu: string, type: string) {
  const f = new File([contenu], nom, { type }); const nav = navigator as Navigator & { standalone?: boolean };
  // Dans une PWA installée sur iPhone, la feuille de partage (« Enregistrer dans Fichiers ») est plus fiable qu'un lien.
  if ((nav.standalone || /iPhone|iPad/.test(nav.userAgent)) && nav.canShare?.({ files: [f] })) { nav.share({ files: [f], title: nom }).catch(() => undefined); return; }
  const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(u), 30000);
}
