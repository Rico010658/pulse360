import { useId, useRef, useState, type PointerEvent } from 'react';
import type { Point } from '../lib/tendance';
import { dateCourte, dateFr, ecart, plus } from '../lib/dates';
import { nb } from '../lib/quantites';

const L = 340, H = 190, G = 34, D = 10, B = 22, HA = 12;
function graduations(a: number, b: number) { const e = b - a || 1, p = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((x) => e / x <= 4) ?? 10000, o: number[] = []; for (let v = Math.ceil(a / p) * p; v <= b + 1e-9; v += p) o.push(v); return o; }
function useCurseur(n: number, x: (i: number) => number) {
  const [i, setI] = useState<number | null>(null), r = useRef<SVGSVGElement>(null);
  const sur = (e: PointerEvent) => { const b = r.current!.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * L; let m = 0; for (let k = 1; k < n; k++) if (Math.abs(x(k) - px) < Math.abs(x(m) - px)) m = k; setI(n ? m : null); };
  return { i: i != null && i < n ? i : null, r, props: { onPointerDown: sur, onPointerMove: (e: PointerEvent) => { if (e.pointerType === 'mouse' || e.buttons) sur(e); }, onPointerLeave: () => setI(null), tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d && n) { e.preventDefault(); setI(Math.max(0, Math.min(n - 1, (i ?? n - 1) + (i == null ? 0 : d)))); } }, onBlur: () => setI(null) } };
}
/** Pesées en points discrets, tendance en trait plein : l'œil suit la tendance, pas la fluctuation du jour. */
export function CourbePoids({ pts, fin, jours, cibles }: { pts: Point[]; fin: string; jours: number; cibles: { nom: string; poids: number }[] }) {
  const deb = plus(fin, -jours), l = pts.filter((p) => p.date >= deb && p.date <= fin), id = useId();
  const v = l.flatMap((p) => [p.poids, p.tendance]), prox = cibles.filter((c) => v.length && c.poids < Math.min(...v) && Math.min(...v) - c.poids < Math.max(4, (Math.max(...v) - Math.min(...v)) * 1.5)).slice(0, 1);
  const a = Math.min(...v, ...prox.map((c) => c.poids)) - 0.6, b = Math.max(...v) + 0.6, d0 = l.length ? Math.max(0, ecart(deb, l[0].date) - 1) : 0, span = Math.max(1, jours - d0);
  const X = (d: string) => G + ((ecart(deb, d) - d0) / span) * (L - G - D), Y = (k: number) => HA + (1 - (k - a) / (b - a)) * (H - HA - B), c = useCurseur(l.length, (i) => X(l[i].date)); if (!l.length) return null; const s = c.i != null ? l[c.i] : null;
  return <figure className="graphe"><figcaption className="legende"><span><i className="trait" />Tendance</span><span><i className="point" />Pesée</span>{prox[0] && <span><i className="tirets" />{prox[0].nom}</span>}</figcaption>
    <svg ref={c.r} viewBox={`0 0 ${L} ${H}`} role="img" aria-labelledby={id} {...c.props}><title id={id}>{`Poids du ${dateFr(l[0].date)} au ${dateFr(l.at(-1)!.date)} : tendance de ${nb(l[0].tendance, 1)} à ${nb(l.at(-1)!.tendance, 1)} kg.`}</title>
      {graduations(a, b).map((g) => <g key={g}><line className="grille" x1={G} x2={L - D} y1={Y(g)} y2={Y(g)} /><text x={G - 6} y={Y(g) + 3.500} textAnchor="end">{nb(g, 1)}</text></g>)}
      {[0, 0.5, 1].map((k) => { const d = plus(deb, Math.round(d0 + span * k)); return <text key={k} x={X(d)} y={H - 5} textAnchor={k === 0 ? 'start' : k === 1 ? 'end' : 'middle'}>{dateCourte(d)}</text>; })}
      {prox.map((p) => <line key={p.nom} className="cible" x1={G} x2={L - D} y1={Y(p.poids)} y2={Y(p.poids)} />)}
      {l.map((p) => <circle key={p.date} className="pesee" cx={X(p.date)} cy={Y(p.poids)} r={l.length > 60 ? 1.6 : 2.600} />)}
      <polyline className="tendance" points={l.map((p) => `${X(p.date)},${Y(p.tendance)}`).join(' ')} />{!s && <circle className="bout" cx={X(l.at(-1)!.date)} cy={Y(l.at(-1)!.tendance)} r="4.500" />}
      {s && <><line className="curseur" x1={X(s.date)} x2={X(s.date)} y1={HA} y2={H - B} /><circle className="bout" cx={X(s.date)} cy={Y(s.tendance)} r="4.500" /></>}
    </svg><p className="lecture" aria-live="polite">{s ? <><b>{dateFr(s.date)}</b> pesée {nb(s.poids, 1)} kg, tendance {nb(s.tendance, 1)} kg</> : 'Touche la courbe pour lire une date.'}</p></figure>;
}
export function Barres({ titre, l, repere, unite, dec = 0, couleur = 'c-p', texte }: { titre: string; l: { date: string; v?: number }[]; repere?: number; unite: string; dec?: number; couleur?: string; texte?: (v: number) => string }) {
  const max = Math.max(1, ...l.map((x) => x.v ?? 0), repere ?? 0) * 1.08, w = (L - G - D) / l.length, X = (i: number) => G + w * i + w / 2, Y = (v: number) => HA + (1 - v / max) * (H - HA - B), c = useCurseur(l.length, X), id = useId(), court = l.length <= 7, f = texte ?? ((v: number) => `${nb(v, dec)} ${unite}`), s = c.i != null ? l[c.i] : null, la = Math.min(22, w - 2);
  if (!l.some((x) => x.v != null)) return null;
  return <figure className="graphe"><figcaption className="legende"><strong>{titre}</strong>{repere != null && <span><i className="tirets" />Repère {f(repere)}</span>}</figcaption>
    <svg ref={c.r} viewBox={`0 0 ${L} ${H}`} role="img" aria-labelledby={id} {...c.props}><title id={id}>{`${titre} : ${l.filter((x) => x.v != null).map((x) => `${dateCourte(x.date)} ${f(x.v!)}`).join(', ')}`}</title>
      {(unite === 'min' ? [30, 60, 120, 180, 240, 300, 600].map((x) => Array.from({ length: Math.floor(max / x) + 1 }, (_, i) => i * x)).find((x) => x.length <= 5) ?? [] : graduations(0, max)).map((g) => <g key={g}><line className="grille" x1={G} x2={L - D} y1={Y(g)} y2={Y(g)} /><text x={G - 6} y={Y(g) + 3.500} textAnchor="end">{unite === 'min' ? nb(g / 60, 1) + ' h' : g >= 1000 ? nb(g / 1000, 1) + 'k' : nb(g, 1)}</text></g>)}
      {l.map((x, i) => x.v == null ? null : <path key={x.date} d={barre(X(i) - la / 2, Y(x.v), la, H - B - Y(x.v))} fill={`var(--${couleur})`} opacity={c.i == null || c.i === i ? 1 : 0.4} />)}
      {repere != null && <line className="cible" x1={G} x2={L - D} y1={Y(repere)} y2={Y(repere)} />}
      {l.map((x, i) => (court || i % Math.ceil(l.length / 4) === 0) && <text key={x.date} x={X(i)} y={H - 5} textAnchor="middle">{court ? new Intl.DateTimeFormat('fr-FR', { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(x.date + 'T00:00Z')) : dateCourte(x.date)}</text>)}
    </svg><p className="lecture" aria-live="polite">{s ? <><b>{dateFr(s.date)}</b> {s.v == null ? 'aucune donnée' : f(s.v)}</> : `Moyenne : ${f(l.filter((x) => x.v != null).reduce((t, x) => t + x.v!, 0) / l.filter((x) => x.v != null).length)}`}</p></figure>;
}
const barre = (x: number, y: number, w: number, h: number) => { const r = Math.min(4, w / 2, Math.max(0, h)); return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`; };
/** Cadran 360° : le tour complet vaut le repère du jour ; les crans marquent la part prévue pour chaque repas. */
export function Cadran({ v, max }: { v: number; max: number }) {
  const R = 84, C = 2 * Math.PI * R, k = Math.min(1, v / max), plusQue = v > max, reste = max - v;
  return <div className="cadran"><svg viewBox="0 0 200 200" aria-hidden="true"><circle className="fond" cx="100" cy="100" r={R} /><circle className="arc" cx="100" cy="100" r={R} strokeDasharray={`${C * k} ${C}`} transform="rotate(-90 100 100)" style={{ opacity: k ? 1 : 0 }} />{[0.23, 0.58, 0.67].map((q) => <line key={q} className="cran" x1="100" x2="100" y1="8" y2="24" transform={`rotate(${q * 360} 100 100)`} />)}</svg>
    <p><strong>{nb(Math.abs(Math.round(reste / 10) * 10))}</strong><span>{plusQue ? 'kcal au-dessus du repère' : 'kcal restantes'}</span><small>{nb(v)} sur {nb(max)}</small></p></div>;
}
