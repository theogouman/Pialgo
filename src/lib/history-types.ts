/** Types partagés (serveur ↔ client) de la frise Historique. */
export type HistoryTheme = "Société" | "Financement" | "Acquisition" | "Bien" | "Gestion et fiscalité" | "Statuts et décisions";
export type HistoryState = "Documenté" | "À vérifier" | "Projet";

export type HistoryItem = {
  id: string;
  title: string;
  summary: string;
  date: string | null; // AAAA-MM-JJ
  theme: HistoryTheme | null;
  state: HistoryState | null;
  /** Dernière modification Notion : clé de cache du contenu. */
  version: string;
};

/** Texte enrichi, mentions résolues côté serveur. */
export type Rich = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  href?: string;
  /** document : ligne de la base Documents ; event : autre événement ; page : autre page Notion. */
  mention?: { kind: "document" | "event" | "page"; id: string };
};

export type Block =
  | { type: "p" | "h1" | "h2" | "h3" | "quote"; rich: Rich[]; children?: Block[] }
  | { type: "ul" | "ol"; rich: Rich[]; children?: Block[] }
  | { type: "todo"; rich: Rich[]; checked: boolean; children?: Block[] }
  | { type: "callout"; rich: Rich[]; icon?: string; children?: Block[] }
  | { type: "toggle"; rich: Rich[]; children?: Block[] }
  | { type: "divider" };
