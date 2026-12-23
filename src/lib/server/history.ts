import "server-only";
import type { Block, HistoryItem, HistoryState, HistoryTheme, Rich } from "@/lib/history-types";
import { env } from "./env";
import { normId, notionHeaders } from "./notion";

/**
 * Base Notion « Historique » : événements, décisions et informations de la SCI.
 * Propriétés : Nom (title), Date (date), Thème (select), État (select), Résumé (text).
 * L'intégration Notion (NOTION_TOKEN) doit avoir accès à la base.
 */
const API = "https://api.notion.com/v1";
export const HISTORY_DATA_SOURCE_ID = env("HISTORY_DATA_SOURCE_ID") ?? "526bad05-6a95-83dd-acac-07eba2d4e5fe";
const HISTORY_DATABASE_ID = env("HISTORY_DATABASE_ID") ?? "581bad056a958359a311011df2ea23a3";

type NRich = {
  type: "text" | "mention" | "equation";
  plain_text: string;
  href: string | null;
  annotations: { bold: boolean; italic: boolean; strikethrough: boolean; underline: boolean; code: boolean };
  mention?: { type: string; page?: { id: string }; link_preview?: { url: string } };
};
type NPage = {
  id: string;
  object: "page";
  last_edited_time: string;
  in_trash?: boolean;
  archived?: boolean;
  parent: { data_source_id?: string; database_id?: string };
  properties: Record<string, unknown>;
};
type NBlock = { id: string; type: string; has_children: boolean } & Record<string, unknown>;

const plain = (rich?: { plain_text: string }[]) => rich?.map((r) => r.plain_text).join("") ?? "";
const prop = <T,>(p: NPage, name: string) => p.properties[name] as T | undefined;

function toItem(p: NPage): HistoryItem {
  return {
    id: p.id,
    title: plain(prop<{ title: NRich[] }>(p, "Nom")?.title) || "Sans titre",
    summary: plain(prop<{ rich_text: NRich[] }>(p, "Résumé")?.rich_text),
    date: prop<{ date: { start: string } | null }>(p, "Date")?.date?.start?.slice(0, 10) ?? null,
    theme: (prop<{ select: { name: string } | null }>(p, "Thème")?.select?.name as HistoryTheme) ?? null,
    state: (prop<{ select: { name: string } | null }>(p, "État")?.select?.name as HistoryState) ?? null,
    version: p.last_edited_time,
  };
}

/** Événements, du plus récent au plus ancien. */
export async function listHistory(): Promise<HistoryItem[]> {
  const pages: NPage[] = [];
  let cursor: string | undefined;
  do {
    const res = await fetch(`${API}/data_sources/${HISTORY_DATA_SOURCE_ID}/query`, {
      method: "POST",
      headers: notionHeaders(),
      body: JSON.stringify({
        page_size: 100,
        start_cursor: cursor,
        sorts: [
          { property: "Date", direction: "descending" },
          { timestamp: "created_time", direction: "descending" },
        ],
      }),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Notion ${res.status}: ${await res.text()}`);
    const json = (await res.json()) as { results: NPage[]; has_more: boolean; next_cursor: string | null };
    pages.push(...json.results.filter((r) => r.object === "page"));
    cursor = json.has_more ? (json.next_cursor ?? undefined) : undefined;
  } while (cursor);
  return pages.filter((p) => !p.in_trash && !p.archived).map(toItem);
}

// ---------- Contenu d'une page ----------

async function children(id: string): Promise<NBlock[]> {
  const out: NBlock[] = [];
  let cursor: string | undefined;
  do {
    const url = `${API}/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`;
    // Contenu peu changeant : cache serveur de 5 minutes.
    const res = await fetch(url, { headers: notionHeaders(), next: { revalidate: 300 } });
    if (!res.ok) throw new Error(`Notion ${res.status}`);
    const json = (await res.json()) as { results: NBlock[]; has_more: boolean; next_cursor: string | null };
    out.push(...json.results);
    cursor = json.has_more ? (json.next_cursor ?? undefined) : undefined;
  } while (cursor);
  return out;
}

type Resolver = { documents: Set<string>; events: Set<string> };

function convertRich(rich: NRich[] | undefined, r: Resolver): Rich[] {
  return (rich ?? []).map((t) => {
    const a = t.annotations;
    const out: Rich = { text: t.plain_text };
    if (a.bold) out.bold = true;
    if (a.italic) out.italic = true;
    if (a.underline) out.underline = true;
    if (a.strikethrough) out.strike = true;
    if (a.code) out.code = true;
    if (t.type === "mention" && t.mention?.type === "page" && t.mention.page) {
      const id = normId(t.mention.page.id);
      out.mention = { kind: r.documents.has(id) ? "document" : r.events.has(id) ? "event" : "page", id };
    } else if (t.href && !/notion\.(so|com)/.test(t.href)) {
      out.href = t.href; // lien web externe (les liens Notion internes ne sont pas exposés)
    }
    return out;
  });
}

const MAP: Record<string, Block["type"]> = {
  paragraph: "p",
  heading_1: "h1",
  heading_2: "h2",
  heading_3: "h3",
  quote: "quote",
  bulleted_list_item: "ul",
  numbered_list_item: "ol",
  to_do: "todo",
  callout: "callout",
  toggle: "toggle",
  divider: "divider",
};

async function convert(blocks: NBlock[], r: Resolver, depth: number): Promise<Block[]> {
  const out: Block[] = [];
  for (const b of blocks) {
    const type = MAP[b.type];
    if (!type) continue; // types non pris en charge (images, tableaux…) : ignorés
    if (type === "divider") {
      out.push({ type: "divider" });
      continue;
    }
    const data = b[b.type] as { rich_text?: NRich[]; checked?: boolean; icon?: { emoji?: string } };
    const kids = b.has_children && depth < 3 ? await convert(await children(b.id), r, depth + 1) : undefined;
    const rich = convertRich(data.rich_text, r);
    if (type === "todo") out.push({ type, rich, checked: Boolean(data.checked), children: kids });
    else if (type === "callout") out.push({ type, rich, icon: data.icon?.emoji, children: kids });
    else out.push({ type, rich, children: kids } as Block);
  }
  return out;
}

/** Vérifie que la page appartient bien à la base Historique avant d'en lire le contenu. */
async function historyPage(id: string): Promise<NPage | null> {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return null;
  const res = await fetch(`${API}/pages/${id}`, { headers: notionHeaders(), cache: "no-store" });
  if (!res.ok) return null;
  const page = (await res.json()) as NPage;
  const parent = page.parent.data_source_id ?? page.parent.database_id;
  if (!parent || ![normId(HISTORY_DATA_SOURCE_ID), normId(HISTORY_DATABASE_ID)].includes(normId(parent))) return null;
  if (page.in_trash || page.archived) return null;
  return page;
}

export async function getHistoryBody(id: string, resolver: Resolver): Promise<{ item: HistoryItem; blocks: Block[] } | null> {
  const page = await historyPage(id);
  if (!page) return null;
  return { item: toItem(page), blocks: await convert(await children(page.id), resolver, 0) };
}
