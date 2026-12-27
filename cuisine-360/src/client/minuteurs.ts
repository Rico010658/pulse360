'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
/** Minuteurs fondés sur l'heure de fin : exacts même si l'iPhone a suspendu l'application. */
export interface Minuteur { id: string; nom: string; duree: number; fin: number | null; reste: number; sonne: boolean }
const CLE = 'c360-minuteurs';
let liste: Minuteur[] = []; const VIDE: Minuteur[] = []; const abo = new Set<() => void>();
let ctx: AudioContext | null = null, tic: ReturnType<typeof setInterval> | undefined;
const poser = (l: Minuteur[]) => { liste = l; try { localStorage.setItem(CLE, JSON.stringify(l)); } catch { /* sans importance */ } abo.forEach((f) => f()); surveiller(); };
export function restaurerMinuteurs() { try { const l = JSON.parse(localStorage.getItem(CLE) ?? '[]') as Minuteur[]; if (l.length) poser(l.filter((m) => !m.fin || Date.now() - m.fin < 36e5)); } catch { /* rien à restaurer */ } }
export const useMinuteurs = () => useSyncExternalStore((f) => { abo.add(f); return () => { abo.delete(f); }; }, () => liste, () => VIDE);
export const resteDe = (m: Minuteur) => (m.fin ? Math.max(0, Math.ceil((m.fin - Date.now()) / 1000)) : m.reste);
export function useTic(actif: boolean) { const [, f] = useState(0); useEffect(() => { if (!actif) return; const i = setInterval(() => f((x) => x + 1), 250); return () => clearInterval(i); }, [actif]); }

/** À appeler sur un appui : iOS n'autorise le son qu'après un geste. */
export function preparerSon() { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* pas de son disponible */ } }
function sonner() {
  navigator.vibrate?.([300, 150, 300]);
  if (!ctx) return;
  for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.28; o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.start(t); o.stop(t + 0.22); }
}
let n = 0;
function surveiller() {
  const utile = liste.some((m) => m.fin || m.sonne);
  if (!utile) { clearInterval(tic); tic = undefined; return; }
  tic ??= setInterval(() => {
    if (liste.some((m) => m.fin && m.fin <= Date.now())) { n = 0; poser(liste.map((m) => (m.fin && m.fin <= Date.now() ? { ...m, fin: null, reste: 0, sonne: true } : m))); }
    if (liste.some((m) => m.sonne) && n++ % 8 === 0) sonner();
  }, 250);
}
export function lancer(id: string, nom: string, duree: number) { preparerSon(); poser([...liste.filter((m) => m.id !== id), { id, nom, duree, fin: Date.now() + duree * 1000, reste: duree, sonne: false }]); }
export const pause = (id: string) => poser(liste.map((m) => (m.id === id ? { ...m, reste: resteDe(m), fin: null } : m)));
export function reprendre(id: string) { preparerSon(); poser(liste.map((m) => (m.id === id ? { ...m, fin: Date.now() + m.reste * 1000 } : m))); }
export const ajouter = (id: string, s: number) => poser(liste.map((m) => (m.id !== id ? m : m.fin ? { ...m, fin: m.fin + s * 1000 } : { ...m, reste: m.reste + s, sonne: false, ...(m.sonne ? { fin: Date.now() + s * 1000 } : {}) })));
export const retirer = (id: string) => poser(liste.filter((m) => m.id !== id));
export const horloge = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return `${h ? h + ':' : ''}${h ? String(m).padStart(2, '0') : m}:${String(x).padStart(2, '0')}`; };
