import "server-only";
import { listDocuments, normId } from "./notion";
import { listHistory } from "./history";

/** Identifiants des documents et des événements (pour rendre les mentions cliquables). */
let memo: { at: number; value: Promise<{ documents: Set<string>; events: Set<string> }> } | null = null;

export function mentionResolver() {
  if (memo && Date.now() - memo.at < 5 * 60_000) return memo.value;
  const value = Promise.all([listDocuments(), listHistory()]).then(([docs, events]) => ({
    documents: new Set(docs.map((d) => normId(d.id))),
    events: new Set(events.map((e) => normId(e.id))),
  }));
  value.catch(() => (memo = null));
  memo = { at: Date.now(), value };
  return value;
}
