"use client";

/**
 * Paramètres d'URL de navigation, tenus à jour sans recharger la page :
 *   ?d=<id>  document ouvert
 *   ?h=<id>  décision (Historique) ouverte
 * Combinables (document ouvert depuis une décision).
 *
 * L'identifiant est une clé courte de 6 caractères (a-z, 0-9) tirée de l'id Notion par
 * hachage : les ids Notion d'un même espace partagent de longs segments, donc en couper
 * un morceau ne suffit pas à les distinguer. 36⁶ ≈ 2 milliards de valeurs : aucun risque
 * de doublon à l'échelle de la SCI. Les anciens liens (id complet) restent reconnus.
 */
export const normId = (id: string) => id.replace(/-/g, "").toLowerCase();

export function shortId(id: string) {
  // FNV-1a 32 bits sur l'id normalisé.
  let h = 0x811c9dc5;
  for (const c of normId(id)) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h % 36 ** 6).toString(36).padStart(6, "0");
}

/** L'élément désigné par un paramètre d'URL (clé courte, ou id complet des anciens liens). */
export function findByParam<T extends { id: string }>(items: Iterable<T>, param: string | null | undefined) {
  if (!param) return undefined;
  const p = param.toLowerCase();
  for (const it of items) if (shortId(it.id) === p || normId(it.id) === p) return it;
  return undefined;
}

export function getParam(key: "d" | "h") {
  if (typeof window === "undefined") return null;
  return new URL(window.location.href).searchParams.get(key);
}

export function setParam(key: "d" | "h", value: string | null) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, shortId(value));
  else url.searchParams.delete(key);
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
}
