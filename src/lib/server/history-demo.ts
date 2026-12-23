import "server-only";
import type { Block, HistoryItem } from "@/lib/history-types";

/** Frise fictive pour le développement local (DEMO_DOCUMENTS=1, jamais en production). */
const id = (n: number) => `00000000-0000-0000-0000-0000000009${String(n).padStart(2, "0")}`;
const T = (text: string, extra: Partial<Block & { bold: boolean }> = {}) => ({ text, ...extra });

export const DEMO_HISTORY: HistoryItem[] = [
  { id: id(1), title: "Rendez-vous comptable — mise en place", summary: "Point avec le cabinet sur la SCI à l’IS, ses obligations, les honoraires et les prochaines démarches.", date: "2026-12-10", theme: "Gestion et fiscalité", state: "Documenté", version: "1" },
  { id: id(2), title: "Projet de location envisagé", summary: "La location meublée de courte durée était envisagée à partir de 2027.", date: "2026-12-10", theme: "Gestion et fiscalité", state: "Projet", version: "1" },
  { id: id(3), title: "Achat de l’appartement et du cellier", summary: "PIALGO est devenue propriétaire le 23 novembre 2026 pour 120 000 €, payés comptant.", date: "2026-11-23", theme: "Acquisition", state: "Documenté", version: "1" },
  { id: id(4), title: "Diagnostics et sécurité lors de l’achat", summary: "DPE C ; anomalies électriques et absence de détecteur de fumée signalées.", date: "2026-11-23", theme: "Bien", state: "À vérifier", version: "1" },
  { id: id(5), title: "Comptes courants : points à confirmer", summary: "Les avances sont distinctes du capital ; leurs conditions de remboursement doivent être confirmées.", date: "2026-11-19", theme: "Financement", state: "À vérifier", version: "1" },
  { id: id(6), title: "Les associés autorisent l’achat", summary: "Les associés ont approuvé l’achat à l’unanimité et donné pouvoir à Corine pour le signer.", date: "2026-11-16", theme: "Acquisition", state: "Documenté", version: "1" },
  { id: id(7), title: "Création de la SCI PIALGO", summary: "PIALGO a été immatriculée à Toulon le 5 novembre 2026.", date: "2026-11-05", theme: "Société", state: "Documenté", version: "1" },
  { id: id(8), title: "Répartition des revenus envisagée", summary: "La répartition 90 % pour Corine figurait dans la version personnalisée.", date: "2026-10-29", theme: "Statuts et décisions", state: "Projet", version: "1" },
  { id: id(9), title: "Pourquoi une SCI à l’IS", summary: "La famille a retenu la SCI à l’IS après avoir comparé une SARL de famille.", date: "2026-10-26", theme: "Gestion et fiscalité", state: "Documenté", version: "1" },
  { id: id(10), title: "Pourquoi la famille a créé PIALGO", summary: "Le projet familial : louer un bien, soutenir Corine et préparer la transmission.", date: "2026-10-25", theme: "Société", state: "Documenté", version: "1" },
];

const STATUTS = "00000000000000000000000000000001";
const PV = "00000000000000000000000000000004";

export function demoBody(pageId: string): Block[] | null {
  const item = DEMO_HISTORY.find((h) => h.id.replace(/-/g, "") === pageId.replace(/-/g, ""));
  if (!item) return null;
  return [
    { type: "h2", rich: [T("En bref")] },
    {
      type: "p",
      rich: [
        T("Le 16 novembre 2026, les quatre associés ont approuvé à l’unanimité l’acquisition pour un prix de "),
        T("120 000 €", { bold: true }),
        T(". Ils ont donné à Corine le pouvoir de signer les actes nécessaires."),
      ],
    },
    {
      type: "p",
      rich: [T("Source : ", { bold: true }), { text: "Acte de propriété", mention: { kind: "document", id: PV } }, T(" et "), { text: "Statuts de la SCI", mention: { kind: "document", id: STATUTS } }, T(".")],
    },
    { type: "h3", rich: [T("1. Situation de la SCI")] },
    { type: "ul", rich: [T("Le compte fiscal professionnel n’est pas encore créé.")] },
    { type: "ul", rich: [T("L’IS est un choix patrimonial : les résultats sont imposés dans la société.")] },
    { type: "callout", icon: "💡", rich: [T("Ce sont des exemples donnés pendant l’échange, pas une simulation validée.")] },
    { type: "h2", rich: [T("À suivre")] },
    { type: "todo", checked: false, rich: [T("Associés : ", { bold: true }), T("créer l’espace professionnel impots.gouv.fr.")] },
    { type: "todo", checked: true, rich: [T("Cabinet : ", { bold: true }), T("envoyer le devis et la lettre de mission.")] },
    { type: "quote", rich: [T("L’échange fixe un cadre de travail, mais ne démontre pas la signature de la mission.")] },
    { type: "p", rich: [T("Voir aussi : "), { text: "Création de la SCI PIALGO", mention: { kind: "event", id: id(7).replace(/-/g, "") } }, T(", "), { text: "Comptable SCI Pialgo", mention: { kind: "page", id: "x" } }] },
  ];
}
