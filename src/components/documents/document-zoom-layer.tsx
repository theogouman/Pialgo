"use client";

import { ZoomPresentation } from "@/components/zoom/zoom";
import { CardVeil } from "./card-veil";
import { Cover } from "./cover";
import { DocumentDetail } from "./document-detail";
import { getThumb } from "./thumbnails";
import type { DocumentItem } from "./types";

const detailPageColor = () => (window.matchMedia("(min-width: 640px)").matches ? null : "#ffffff");

/**
 * Fiche document zoomée depuis n'importe quelle source (carte de la grille, mention
 * dans un événement…). À placer dans un <ZoomProvider> dont les sources ont pour id
 * l'id du document.
 */
export function DocumentZoomLayer({ documents, veil = false }: { documents: DocumentItem[]; veil?: boolean }) {
  const byId = new Map(documents.map((d) => [d.id, d]));
  return (
    <ZoomPresentation
      labelledBy="doc-title"
      getMeta={(id) => {
        const doc = byId.get(id);
        if (!doc) return { aspect: 1 };
        const t = getThumb(doc);
        return { aspect: t.aspect, align: t.align };
      }}
      renderObject={(id) => {
        const doc = byId.get(id);
        return doc ? <Cover doc={doc} /> : null;
      }}
      renderOverlay={
        veil
          ? (id) => {
              const doc = byId.get(id);
              return doc ? <CardVeil title={doc.title} /> : null;
            }
          : undefined
      }
      // Sur mobile la vue détail est plein écran et blanche : Safari prend la même teinte.
      pageColor={detailPageColor}
      contentClassName="flex min-h-full items-stretch justify-center sm:items-start sm:px-6 sm:py-14"
      panelClassName="w-full sm:max-w-[680px]"
      surfaceClassName="bg-white sm:rounded-[32px] sm:shadow-[0_1px_2px_rgba(20,20,20,0.06),0_30px_80px_-20px_rgba(20,20,20,0.3)]"
    >
      {(id) => {
        const doc = byId.get(id);
        return doc ? <DocumentDetail doc={doc} /> : null;
      }}
    </ZoomPresentation>
  );
}
