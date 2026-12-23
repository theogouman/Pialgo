"use client";

import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ZoomSource, useZoom } from "@/components/zoom/zoom";
import { CardVeil } from "./card-veil";
import { pruneCache } from "./file-cache";
import { Cover } from "./cover";
import { DocumentZoomLayer } from "./document-zoom-layer";
import { prefetchDocument, requestThumb } from "./thumbnails";
import { getParam, normId } from "@/lib/url-state";
import type { DocumentItem } from "./types";

function DocumentCard({ doc, index }: { doc: DocumentItem; index: number }) {
  const { open } = useZoom();
  const ref = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          requestThumb(doc);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [doc]);

  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 14, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ type: "spring", visualDuration: 0.5, bounce: 0.1, delay: Math.min(index, 12) * 0.04 }}
    >
      <motion.button
        ref={ref}
        type="button"
        data-zoom-trigger={doc.id}
        onPointerDown={() => prefetchDocument(doc)}
        onClick={() => {
          prefetchDocument(doc);
          open(doc.id);
        }}
        whileTap={reduce ? undefined : { scale: 0.97 }}
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        className="group block w-full cursor-pointer rounded-[22px] p-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-mute/50"
        aria-label={`Ouvrir ${doc.title}`}
      >
        <ZoomSource id={doc.id} className="relative aspect-[4/5] w-full rounded-[18px] bg-cloud">
          <Cover doc={doc} />
          <CardVeil title={doc.title} />
        </ZoomSource>
      </motion.button>
    </motion.li>
  );
}

export function DocumentGrid({ documents }: { documents: DocumentItem[] }) {

  // Lien profond ?d=<document> : la carte est amenée à l'écran puis s'ouvre.
  const { open } = useZoom();
  useEffect(() => {
    const d = getParam("d");
    const doc = d ? documents.find((x) => normId(x.id) === d) : undefined;
    if (!doc) return;
    prefetchDocument(doc);
    document.querySelector(`[data-zoom-trigger="${doc.id}"]`)?.scrollIntoView({ block: "center" });
    const t = setTimeout(() => open(doc.id), 450);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Purge du cache local : documents supprimés ou modifiés dans Notion.
  useEffect(() => {
    const t = setTimeout(() => void pruneCache(documents), 3000);
    return () => clearTimeout(t);
  }, [documents]);
  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
        {documents.map((doc, i) => (
          <DocumentCard key={doc.id} doc={doc} index={i} />
        ))}
      </ul>

      <DocumentZoomLayer documents={documents} veil />
    </>
  );
}
