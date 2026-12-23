import type { HistoryItem, HistoryState, HistoryTheme } from "@/lib/history-types";

/** Teintes sourdes, accordées au thème pierre/encre de l'application. */
export const THEME_COLORS: Record<HistoryTheme, string> = {
  Société: "#4F6D8F",
  Financement: "#4E7D62",
  Acquisition: "#7A63A0",
  Bien: "#B07045",
  "Gestion et fiscalité": "#9C8236",
  "Statuts et décisions": "#A8524C",
};
export const themeColor = (t: HistoryTheme | null) => (t ? THEME_COLORS[t] : "#8A877F");

/** Lavis de couleur en tête de carte / de fiche (hauteur fixe : identique à toutes les tailles). */
export const wash = (t: HistoryTheme | null, height = 120) =>
  `linear-gradient(180deg, color-mix(in srgb, ${themeColor(t)} 11%, white) 0px, white ${height}px)`;

export const STATE_INFO: Record<HistoryState, { label: string; hint: string; color: string } | null> = {
  Documenté: { label: "Documenté", hint: "Établi par des documents de la SCI.", color: "#4E7D62" },
  "À vérifier": { label: "À vérifier", hint: "Des points restent à confirmer.", color: "#B07A2A" },
  Projet: { label: "Projet", hint: "Une intention, pas une décision actée.", color: "#4F6D8F" },
};

const at = (iso: string) => new Date(`${iso}T12:00:00`);

export const shortDate = (iso: string | null) =>
  iso ? at(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "Date inconnue";

export const longDate = (iso: string | null) => {
  if (!iso) return "Date inconnue";
  const s = at(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const monthLabel = (iso: string | null) => {
  if (!iso) return "Sans date";
  const s = at(iso).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const days = (a: string, b: string) => Math.round((at(a).getTime() - at(b).getTime()) / 86_400_000);

/** Écart avec l'événement précédent dans la frise (plus récent), lisible. */
export function gapLabel(newer: string | null, older: string | null) {
  if (!newer || !older) return null;
  const d = days(newer, older);
  if (d <= 0) return "Le même jour";
  if (d === 1) return "La veille";
  if (d < 14) return `${d} jours plus tôt`;
  if (d < 60) return `${Math.round(d / 7)} semaines plus tôt`;
  return `${Math.round(d / 30)} mois plus tôt`;
}

/** « il y a 3 semaines » à partir d'aujourd'hui. */
export function agoLabel(iso: string | null) {
  if (!iso) return "";
  const d = days(new Date().toISOString().slice(0, 10), iso);
  if (d <= 0) return "aujourd’hui";
  if (d === 1) return "hier";
  if (d < 14) return `il y a ${d} jours`;
  if (d < 60) return `il y a ${Math.round(d / 7)} semaines`;
  if (d < 730) return `il y a ${Math.round(d / 30)} mois`;
  return `il y a ${Math.round(d / 365)} ans`;
}

export type TimelineRow = {
  item: HistoryItem;
  index: number;
  /** Premier événement de son mois : nœud d'époque sur la ligne. */
  monthStart: boolean;
  month: string;
  /** Écart avec l'événement précédent (plus récent). */
  gap: string | null;
};

export function buildRows(items: HistoryItem[]): TimelineRow[] {
  return items.map((item, index) => {
    const prev = items[index - 1];
    const month = monthLabel(item.date);
    return {
      item,
      index,
      month,
      monthStart: !prev || monthLabel(prev.date) !== month,
      gap: prev ? gapLabel(prev.date, item.date) : null,
    };
  });
}
