'use client';
import { ecrire, parId } from '../client/store';
import { retour, remplacer } from '../client/router';
import Editeur from './Editeur';
import { Entete, dire } from './ui';
export default function EditeurPage({ id }: { id: string }) {
  const r = id === 'nouvelle' ? undefined : parId(id);
  return <><Entete t={!r ? 'Nouvelle recette' : r.origine === 'perso' ? 'Modifier ma recette' : 'Ma version'} retour={retour} sous={r && r.origine !== 'perso' ? 'Enregistrée dans ton carnet ; l’originale reste intacte.' : undefined} />
    <Editeur mode="perso" initial={r} annuler={retour} sauver={async (x) => { await ecrire('perso', 'perso-' + x.id, { recette: x, ...(r && r.origine !== 'perso' ? { de: r.id } : {}) }); dire('Recette enregistrée dans ton carnet'); remplacer('/r/' + x.id); }} /></>;
}
