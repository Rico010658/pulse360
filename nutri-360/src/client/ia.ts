/**
 * Assistance par IA, facultative : clé Anthropic personnelle, saisie dans l'application et chiffrée sur l'appareil.
 * Rien ne part sans consentement ; seules les rubriques cochées accompagnent une question.
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { Etat } from '../lib/etat';
import { nb } from '../lib/quantites';
import { habitudes } from '../lib/coach';
import { kcalDe } from '../lib/nutriments';
import { store, type Liaison } from './store';

export const MODELE = 'claude-opus-5-6';
export const iaPrete = () => { const l = store.lire('liaisons', 'ia'); return !!(l?.actif && l.secret && l.consentement); };
async function client(cle?: string) { const { default: A } = await import('@anthropic-ai/sdk'); return { A, c: new A({ apiKey: cle ?? store.lire('liaisons', 'ia')!.secret!, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 120_000 }) }; }
const COMMUN = { model: MODELE, max_tokens: 16000, betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const };

export async function expliquer(e: unknown): Promise<string> {
  const { default: A } = await import('@anthropic-ai/sdk');
  if (e instanceof A.AuthenticationError) return 'Clé refusée. Vérifie-la dans la console Anthropic.';
  if (e instanceof A.PermissionDeniedError) return 'Ta clé n’a pas accès à ce modèle.';
  if (e instanceof A.RateLimitError) return 'Limite de requêtes atteinte. Réessaie dans une minute.';
  if (e instanceof A.APIConnectionError) return 'Pas de connexion avec le service d’IA.';
  if (e instanceof A.BadRequestError) return /credit|billing/i.test(e.message) ? 'Crédit épuisé sur ton compte Anthropic.' : 'La demande a été refusée par le service d’IA.';
  if (e instanceof A.APIError) return 'Le service d’IA est momentanément indisponible.';
  return e instanceof Error ? e.message : 'Erreur inconnue.';
}
/** Vérifie la clé sans envoyer de donnée personnelle et sans coût : lecture de la fiche du modèle. */
export async function testerCle(cle: string) { const { c } = await client(cle); await c.models.retrieve(MODELE); }

export interface Plat { nom: string; g: number; kcal: number; p: number; gl: number; l: number; f: number; confiance: 'haute' | 'moyenne' | 'basse' }
const SCHEMA = { type: 'object', additionalProperties: false, required: ['aliments', 'remarque'], properties: {
  aliments: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['nom', 'grammes', 'proteines_100g', 'glucides_100g', 'lipides_100g', 'fibres_100g', 'confiance'], properties: { nom: { type: 'string' }, grammes: { type: 'number' }, proteines_100g: { type: 'number' }, glucides_100g: { type: 'number' }, lipides_100g: { type: 'number' }, fibres_100g: { type: 'number' }, confiance: { type: 'string', enum: ['haute', 'moyenne', 'basse'] } } } },
  remarque: { type: 'string' } } } as const;
type Sortie = { aliments: { nom: string; grammes: number; proteines_100g: number; glucides_100g: number; lipides_100g: number; fibres_100g: number; confiance: Plat['confiance'] }[]; remarque: string };

/** Réduit la photo et la redessine : la position GPS et les autres métadonnées ne partent pas. */
export async function preparer(f: Blob, max = 1400): Promise<string> {
  const u = URL.createObjectURL(f); try { const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85).split(',')[1]; } finally { URL.revokeObjectURL(u); }
}
export function lirePlats(s: Sortie): Plat[] {
  const b = (x: number, m: number) => Math.min(m, Math.max(0, Number.isFinite(x) ? x : 0));
  // L'énergie est recalculée depuis les nutriments : on n'affiche pas un total inventé séparément.
  return s.aliments.slice(0, 20).map((a) => { const g = Math.round(b(a.grammes, 2000)), m = { p: b(a.proteines_100g, 100), g: b(a.glucides_100g, 100), l: b(a.lipides_100g, 100), f: b(a.fibres_100g, 60) }; return { nom: a.nom.slice(0, 80), g, kcal: Math.round(kcalDe(m)), p: m.p, gl: m.g, l: m.l, f: m.f, confiance: a.confiance }; }).filter((a) => a.g > 0);
}
export async function analyserPhoto(photo: Blob, precision: string): Promise<{ plats: Plat[]; remarque: string }> {
  const { c } = await client(), data = await preparer(photo);
  const flux = c.beta.messages.stream({ ...COMMUN, output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
    system: 'Tu estimes le contenu d’une assiette à partir d’une photo, pour un journal alimentaire français. Liste chaque aliment visible séparément, avec sa masse telle que servie et ses nutriments pour 100 g sous cette forme (cuit si cuit). Compte la matière grasse de cuisson probable comme un aliment à part. Baisse la confiance dès que la quantité ou la composition est cachée. Si la photo ne montre pas de nourriture, renvoie une liste vide et dis-le dans la remarque. Remarque : une phrase courte en français, sur la principale incertitude.',
    messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: precision.trim() ? `Précision de la personne : ${precision.trim().slice(0, 500)}` : 'Estime cette assiette.' }] }] });
  const m = await flux.finalMessage(); controler(m.stop_reason);
  const t = m.content.filter((x) => x.type === 'text').map((x) => x.text).join(''); let s: Sortie; try { s = JSON.parse(t); } catch { throw new Error('Réponse illisible. Réessaie.'); }
  return { plats: lirePlats(s), remarque: s.remarque };
}
function controler(s: string | null) { if (s === 'refusal') throw new Error('Le service d’IA a refusé cette demande.'); if (s === 'max_tokens' || s === 'schema_enforcement_failed') throw new Error('Réponse incomplète. Réessaie.'); }

export function contexte(e: Etat, p: NonNullable<Liaison['partage']>): string {
  const l = [`Repères du jour : ${e.cible.kcal} kcal, ${e.cible.p} g de protéines, ${e.cible.g} g de glucides, ${e.cible.l} g de lipides, ${e.cible.f} g de fibres.`, `Équipement : ${e.p.appareils.join(', ') || 'non précisé'}. Foyer : ${e.p.adultes} adultes, ${e.p.enfants} enfants. Évite : ${[...e.p.sans, ...e.p.allergenes].join(', ') || 'rien'}.`];
  if (p.journal) l.push(`Déjà mangé : ${(e.jour?.entrees ?? []).map((x) => `${x.nom} ${Math.round(x.qte)} g`).join(', ') || 'rien de noté'} (${Math.round(e.mange.kcal)} kcal, ${Math.round(e.mange.p)} g de protéines).`, ...habitudes(e).l.map((x) => x.texte));
  if (p.poids) l.push(`Poids de tendance ${nb(e.kg, 1)} kg, objectif final ${nb(e.p.final, 1)} kg, évolution ${e.kgSem == null ? 'inconnue' : `${nb(e.kgSem, 2)} kg/semaine`}.`);
  if (p.sante) l.push(`Activité : ${e.act.map((a) => `${a.sport} ${a.min} min`).join(', ') || 'aucune séance'}, ${e.sante?.v.pas ?? '?'} pas. Récupération : ${e.recup.signes.map((s) => s.texte).join(', ') || 'inconnue'}.`);
  return l.join('\n');
}
export async function discuter(e: Etat, histo: { de: 'moi' | 'coach'; texte: string }[], surTexte: (t: string) => void): Promise<string> {
  const { c } = await client(), part = store.lire('liaisons', 'ia')?.partage ?? { journal: false, sante: false, poids: false };
  const messages: Anthropic.Beta.BetaMessageParam[] = []; for (const m of histo.slice(-12)) { const role = m.de === 'moi' ? 'user' : 'assistant', d = messages.at(-1); if (d?.role === role) d.content += `\n\n${m.texte}`; else if (messages.length || role === 'user') messages.push({ role, content: m.texte }); }
  const flux = c.beta.messages.stream({ ...COMMUN, output_config: { effort: 'low' }, messages,
    system: `Tu es le coach nutrition de l'application NUTRI 360. Tu parles français, tu tutoies, en 120 mots au plus, sans markdown ni titre. Tu vises une perte de poids durable et une alimentation variée : jamais de régime restrictif, de jeûne, de culpabilisation ni de compensation après un écart. N'applique aucun objectif de poids aux enfants. Tes chiffres sont des estimations, pas une prescription : pour un symptôme, un traitement ou un trouble alimentaire, oriente vers un médecin. Si une information te manque, dis-le.\n\nContexte partagé par la personne :\n${contexte(e, part)}` });
  flux.on('text', (_d, t) => surTexte(t)); const m = await flux.finalMessage(); controler(m.stop_reason); return m.content.filter((x) => x.type === 'text').map((x) => x.text).join('').trim() || 'Je n’ai pas pu répondre. Reformule ta question.';
}
