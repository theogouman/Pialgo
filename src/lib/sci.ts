/**
 * Identité légale de la SCI — informations PUBLIQUES (registre du commerce) :
 * extrait Kbis (RCS Toulon, 05/11/2026) et synthèse INPI (formalité J00296704927).
 *
 * Le RIB et les informations personnelles des associés ne sont PAS ici (ce dépôt est
 * public) : ils viennent de variables d'environnement, voir src/lib/server/sci-private.ts.
 *
 * `copy` est la valeur placée dans le presse-papiers (sans espaces de mise en forme).
 */
export type IdentityField = {
  id: string;
  label: string;
  value: string;
  copy: string;
  hint?: string;
  /** Texte long affiché sur plusieurs lignes (objet social…). */
  long?: boolean;
};

export type IdentitySection = {
  id: string;
  title: string;
  fields: IdentityField[];
  /** Libellé du bouton de copie de la section (sinon : pas de bouton). */
  copyLabel?: string;
  /** Message affiché quand la section n'est pas renseignée. */
  empty?: string;
};

const SIEGE = "110 Rue des Eucalyptus, 83220 Le Pradet";
const OBJET =
  "L'acquisition, par voie d'achat, d'apport ou autrement, la détention, l'administration, la restauration et/ou la construction de tous immeubles bâtis et/ou non bâtis, leur mise à disposition au bénéfice de tout ou partie des associés et/ou leur mise en location";

export const PUBLIC_SECTIONS: IdentitySection[] = [
  {
    id: "identification",
    title: "Identification",
    copyLabel: "Copier",
    fields: [
      { id: "nom", label: "Nom", value: "PIALGO", copy: "PIALGO", hint: "Dénomination sociale" },
      { id: "forme", label: "Forme juridique", value: "Société civile immobilière (SCI)", copy: "Société civile immobilière" },
      { id: "siren", label: "SIREN", value: "132 282 179", copy: "132282179" },
      { id: "siret", label: "SIRET du siège", value: "132 282 179 00010", copy: "13228217900010" },
      { id: "rcs", label: "Immatriculation RCS", value: "132 282 179 R.C.S. Toulon", copy: "132 282 179 R.C.S. Toulon" },
      { id: "immatriculation", label: "Date d'immatriculation", value: "05/11/2026", copy: "05/11/2026", hint: "RCS Toulon et RNE" },
      { id: "euid", label: "Numéro d’identification européen (EUID)", value: "FR8305.132282179", copy: "FR8305.132282179" },
      { id: "capital", label: "Capital social", value: "1 000,00 €", copy: "1000" },
      { id: "siege", label: "Adresse du siège", value: SIEGE, copy: "110 Rue des Eucalyptus 83220 Le Pradet" },
    ],
  },
  {
    id: "activite",
    title: "Activité",
    copyLabel: "Copier",
    fields: [
      {
        id: "naf",
        label: "Code NAF / APE",
        value: "6820B",
        copy: "6820B",
        hint: "Location de terrains et d’autres biens immobiliers",
      },
      { id: "nature", label: "Nature de l'activité", value: "Gestion de biens", copy: "Gestion de biens" },
      { id: "objet", label: "Objet social", value: OBJET, copy: OBJET, long: true },
      { id: "debut", label: "Date de commencement d'activité", value: "28/10/2026", copy: "28/10/2026" },
      { id: "duree", label: "Durée de la société", value: "99 ans", copy: "99 ans", hint: "Jusqu'au 05/11/2125" },
    ],
  },
  {
    id: "fiscalite",
    title: "Fiscalité et comptabilité",
    copyLabel: "Copier",
    fields: [
      {
        id: "cloture",
        label: "Date de clôture de l'exercice social",
        value: "31/12",
        copy: "31/12",
        hint: "Première clôture : 31/12/2027",
      },
      { id: "is", label: "Imposition des bénéfices", value: "Impôt sur les sociétés — réel simplifié", copy: "IS réel simplifié" },
      { id: "tva", label: "TVA", value: "Hors champ ou exonérée", copy: "Activité hors champ ou exonérée de TVA" },
    ],
  },
  {
    id: "formalites",
    title: "Formalités",
    copyLabel: "Copier",
    fields: [
      { id: "liasse", label: "Numéro de liasse", value: "J00296704927", copy: "J00296704927", hint: "Guichet unique INPI, validée le 05/11/2026" },
      { id: "gestion", label: "Numéro de gestion (greffe)", value: "2026D01273", copy: "2026D01273" },
      {
        id: "greffe",
        label: "Greffe",
        value: "Tribunal de commerce de Toulon",
        copy: "Greffe du Tribunal de Commerce de Toulon",
        hint: "140 boulevard Maréchal Leclerc, CS 30509, 83041 Toulon Cedex",
      },
      { id: "publication", label: "Publication légale", value: "27/11/2026", copy: "27/11/2026", hint: "Journal : mesinfos.fr" },
    ],
  },
];

/** Bloc texte d'une liste de sections (copie « Tout copier » ou d'une section). */
export function sectionsAsText(sections: IdentitySection[]) {
  return sections
    .filter((s) => s.fields.length)
    .map((s) => [s.title.toUpperCase(), ...s.fields.map((f) => `${f.label} : ${f.copy}`)].join("\n"))
    .join("\n\n");
}
