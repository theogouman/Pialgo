"use client";

import { useEffect, useState } from "react";
import type { Block, HistoryItem } from "@/lib/history-types";
import { historyCacheKey, readEntry, writeEntry } from "@/components/documents/file-cache";

/**
 * Contenu des événements : mémoire de l'onglet → cache local (Cache Storage, versionné
 * par la date de modification Notion) → API. Un événement lu une fois s'ouvre ensuite
 * instantanément, même après rechargement.
 */
const mem = new Map<string, Promise<Block[]>>();

export function loadBody(item: HistoryItem): Promise<Block[]> {
  const key = historyCacheKey(item.id, item.version);
  let p = mem.get(key);
  if (!p) {
    p = (async () => {
      const hit = await readEntry(key);
      if (hit) return JSON.parse(await hit.blob.text()) as Block[];
      const res = await fetch(`/api/history/${item.id}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { blocks } = (await res.json()) as { blocks: Block[] };
      void writeEntry(key, new Blob([JSON.stringify(blocks)], { type: "application/json" }));
      return blocks;
    })();
    p.catch(() => mem.delete(key));
    mem.set(key, p);
  }
  return p;
}

export function useBody(item: HistoryItem) {
  const [state, setState] = useState<{ id: string; blocks?: Block[]; error?: boolean }>({ id: item.id });
  useEffect(() => {
    let alive = true;
    loadBody(item).then(
      (blocks) => alive && setState({ id: item.id, blocks }),
      () => alive && setState({ id: item.id, error: true }),
    );
    return () => {
      alive = false;
    };
  }, [item]);
  return state.id === item.id ? state : { id: item.id };
}
