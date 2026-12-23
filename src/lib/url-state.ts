"use client";

/**
 * Paramètres d'URL de navigation, tenus à jour sans recharger la page :
 *   ?d=<id>  document ouvert
 *   ?h=<id>  décision (Historique) ouverte
 * Combinables (document ouvert depuis une décision). Identifiants Notion sans tirets.
 */
export const normId = (id: string) => id.replace(/-/g, "").toLowerCase();

export function getParam(key: "d" | "h") {
  if (typeof window === "undefined") return null;
  return new URL(window.location.href).searchParams.get(key);
}

export function setParam(key: "d" | "h", value: string | null) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, normId(value));
  else url.searchParams.delete(key);
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
}
