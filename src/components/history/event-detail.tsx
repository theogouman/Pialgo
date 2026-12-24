"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { HistoryItem } from "@/lib/history-types";
import type { DocumentItem } from "@/components/documents/types";
import { DocumentZoomLayer } from "@/components/documents/document-zoom-layer";
import { ZoomProvider, ZoomSecondary, ZoomTarget, useZoom, type ZoomContextValue } from "@/components/zoom/zoom";
import { useBody } from "./history-store";
import { RichContent, type MentionHandlers } from "./rich-content";
import { ThemeTag } from "./event-card";
import { findByParam } from "@/lib/url-state";
import { agoLabel, longDate, wash } from "./theme-ui";

/** Document à ouvrir automatiquement dans une décision (lien profond ?h=…&d=…). */
const pending = new Map<string, string>();
export const pendingDocument = {
  set: (eventId: string, docId: string) => pending.set(eventId, docId),
  take: (eventId: string) => {
    const d = pending.get(eventId);
    pending.delete(eventId);
    return d;
  },
};

/**
 * Fiche d'un événement (niveau 1 du zoom). Elle porte son propre niveau de zoom pour les
 * documents mentionnés : la pastille s'agrandit en fiche document, puis en visionneuse.
 */
export function EventDetail(props: {
  item: HistoryItem;
  documents: DocumentItem[];
  docsById: Map<string, DocumentItem>;
  eventTitle: (id: string) => string | null;
  openEvent: (id: string) => void;
}) {
  const sheet = useZoom();
  return (
    <ZoomProvider>
      <Body {...props} sheet={sheet} />
      <DocsLayer documents={props.documents} sheet={sheet} />
    </ZoomProvider>
  );
}

/** Document ouvert depuis la décision : « ‹ Décision » referme le document, ✕ referme tout. */
function DocsLayer({ documents, sheet }: { documents: DocumentItem[]; sheet: ZoomContextValue }) {
  const docs = useZoom();
  return (
    <DocumentZoomLayer
      documents={documents}
      context={{
        backLabel: "Décision",
        onCloseAll: () => {
          docs.dismiss(); // le document s'efface…
          setTimeout(sheet.close, 90); // …pendant que la décision rejoint sa carte
        },
      }}
    />
  );
}

function Body({
  item,
  docsById,
  eventTitle,
  openEvent,
  sheet,
}: {
  item: HistoryItem;
  docsById: Map<string, DocumentItem>;
  eventTitle: (id: string) => string | null;
  openEvent: (id: string) => void;
  sheet: ZoomContextValue;
}) {
  const body = useBody(item);
  const m: MentionHandlers = { documents: docsById, eventTitle, openEvent };
  const docs = useZoom();

  // Lien profond : une fois le contenu (et ses sources) affiché, le document s'ouvre.
  useEffect(() => {
    if (!body.blocks) return;
    const d = pendingDocument.take(item.id.replace(/-/g, "").toLowerCase());
    const doc = findByParam(docsById.values(), d);
    if (!doc) return;
    const t = setTimeout(() => docs.open(doc.id), 380);
    return () => clearTimeout(t);
  }, [body.blocks, item.id, docsById, docs]);
  // Révélation ligne à ligne une fois le contenu là (classe posée à la frame suivante).
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!body.blocks) return;
    const r = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(r);
  }, [body.blocks]);

  return (
    <div className="relative flex min-h-[calc(100dvh-env(safe-area-inset-top)-44px)] flex-col sm:min-h-0">
      {/* La fiche elle-même est l'objet zoomé (derrière ce contenu) : cible plein cadre. */}
      <ZoomTarget zoom={sheet} className="pointer-events-none absolute inset-0 rounded-t-[28px] sm:rounded-[32px] data-[zoom-live]:bg-white" />

      <ZoomSecondary zoom={sheet} className="relative">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-56 rounded-t-[28px] sm:rounded-t-[32px]" style={{ background: wash(item.theme, 220) }} />
        {/* Poignée iOS : la feuille se referme en glissant vers le bas. */}
        <div aria-hidden className="relative flex justify-center pt-2 sm:hidden">
          <span className="h-[5px] w-9 rounded-full bg-ink/15" />
        </div>
        <div className="relative flex justify-end px-3 pt-1 sm:px-4 sm:pt-4">
          <button
            type="button"
            onClick={sheet.close}
            className="grid size-9 place-items-center rounded-full bg-white/80 text-ink-soft shadow-[0_1px_2px_rgba(20,20,20,0.06)] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mute/50"
            aria-label="Fermer"
          >
            <X className="size-[18px]" strokeWidth={2} />
          </button>
        </div>

        <header className="relative px-5 pb-6 pt-2 sm:px-8">
          <p className="text-[14px] font-medium text-ink-soft">
            {longDate(item.date)}
            {item.date && <span className="text-mute"> · {agoLabel(item.date)}</span>}
          </p>
          <h2 id="event-title" className="mt-2 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink sm:text-[32px]">
            {item.title}
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <ThemeTag item={item} className="text-[13px]" />
          </div>
          {item.summary && <p className="mt-5 text-[17px] leading-relaxed text-ink">{item.summary}</p>}
        </header>
      </ZoomSecondary>

      <ZoomSecondary zoom={sheet} offset={16} className="relative border-t border-line px-5 pb-12 pt-6 sm:px-8 sm:pb-10">
        {body.blocks ? (
          <div className={`t-body ${shown ? "is-shown" : ""}`}>
            {body.blocks.length ? (
              <RichContent blocks={body.blocks} m={m} />
            ) : (
              <p className="text-[15px] text-mute">Pas de détail supplémentaire pour cet événement.</p>
            )}
          </div>
        ) : body.error ? (
          <p className="text-[15px] text-mute">Le contenu n’a pas pu être chargé. Vérifiez votre connexion et rouvrez la fiche.</p>
        ) : (
          <BodySkeleton />
        )}
      </ZoomSecondary>
    </div>
  );
}

function BodySkeleton() {
  return (
    <div aria-label="Chargement" className="t-skel-skeleton is-pulsing relative flex flex-col gap-3">
      <div className="h-4 w-1/3 rounded-full bg-[#DDD9D1]" />
      <div className="h-3 w-full rounded-full bg-[#E5E2DB]" />
      <div className="h-3 w-[92%] rounded-full bg-[#E5E2DB]" />
      <div className="h-3 w-[80%] rounded-full bg-[#E5E2DB]" />
      <div className="mt-3 h-3 w-full rounded-full bg-[#E5E2DB]" />
      <div className="h-3 w-[70%] rounded-full bg-[#E5E2DB]" />
    </div>
  );
}
