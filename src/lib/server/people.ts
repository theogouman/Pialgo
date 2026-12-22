import "server-only";
import { isPersonId, type PersonId } from "@/lib/people";
import { env } from "./env";

/**
 * Liste blanche des adresses autorisées, HORS du dépôt (public) : variable
 * d'environnement AUTH_EMAILS (Vercel, chiffrée), JSON de la forme
 *   {"theo":["…","…"],"corine":["…"],"melanie":["…"],"laura":["…"]}
 * Une personne peut avoir plusieurs adresses : le code est envoyé à toutes.
 */
let cache: Partial<Record<PersonId, string[]>> | null = null;

function allowlist(): Partial<Record<PersonId, string[]>> {
  if (cache) return cache;
  const raw = env("AUTH_EMAILS");
  const parsed: Partial<Record<PersonId, string[]>> = {};
  if (raw) {
    try {
      for (const [id, list] of Object.entries(JSON.parse(raw) as Record<string, unknown>)) {
        if (!isPersonId(id) || !Array.isArray(list)) continue;
        const emails = list.filter((e): e is string => typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
        if (emails.length) parsed[id] = emails;
      }
    } catch {
      console.error("[auth] AUTH_EMAILS n'est pas un JSON valide.");
    }
  } else {
    console.error("[auth] AUTH_EMAILS n'est pas configurée : personne ne peut recevoir de code.");
  }
  cache = parsed;
  return parsed;
}

/** Adresses d'une personne (vide si non configurée : aucun code n'est envoyé). */
export function emailsFor(id: PersonId): string[] {
  return allowlist()[id] ?? [];
}

/** "jean@exemple.fr" -> "j•••@exemple.fr" */
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 1)}•••@${domain}`;
}
