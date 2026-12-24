"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import { ZoomPresentation, ZoomSecondary, ZoomTarget, useZoom } from "@/components/zoom/zoom";
import { Cover } from "./cover";
import { getThumb, requestPage, useThumb, usePdfPage } from "./thumbnails";
import type { DocumentItem } from "./types";
import { DownloadButton } from "./download-button";

/** Visionneuse plein écran (niveau 2 du zoom), dans le même onglet. */
export function DocumentViewer({ doc }: { doc: DocumentItem }) {
  return (
    <ZoomPresentation
      labelledBy="viewer-title"
      getMeta={() => {
        const t = getThumb(doc);
        return { aspect: t.aspect, align: t.align };
      }}
      renderObject={() => <Cover doc={doc} />}
      backdropClassName="bg-[#0f0f0f]"
      pageColor="#0f0f0f"
      pinchToClose={false}
      handoff
      contentClassName="min-h-full"
      panelClassName="w-full"
    >
      {() => <ViewerBody doc={doc} />}
    </ZoomPresentation>
  );
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

function ViewerBody({ doc }: { doc: DocumentItem }) {
  const { close } = useZoom();
  const thumb = useThumb(doc);
  const main = doc.files[0];
  const isPdf = main?.kind === "pdf";
  const aspect = thumb.aspect;
  // Image : entière à l'écran. PDF : pleine largeur (lecture en défilant). Autre : vignette.
  const width =
    thumb.status === "art"
      ? "min(100%, 420px)"
      : isPdf
        ? "min(100%, 880px)"
        : `min(100%, 1100px, calc((100dvh - 96px) * ${aspect}))`;
  const pageCount = thumb.status === "ready" ? thumb.pages : 1;
  // Page 1 nette pour le zoom (la miniature sert à l'animation d'ouverture).
  const page1 = usePdfPage(doc.id, 1);
  useEffect(() => {
    if (isPdf) requestPage(doc, 1);
  }, [doc, isPdf]);

  // ---------- Zoom du document ----------
  // Le zoom change la largeur réelle de la colonne, image par image, et recale le
  // défilement pour que le point sous les doigts reste fixe. Aucune transformation CSS
  // sur la colonne : agrandie (jusqu'à 3× sur plusieurs pages), elle formerait un calque
  // trop grand pour iOS, qui le jette (écran noir au dézoom).
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const hRef = useRef<HTMLDivElement>(null);
  const colRef = useRef<HTMLDivElement>(null);
  const anim = useRef(0);

  const colWidth = useCallback((z: number) => (z > 1.01 ? `calc(${width} * ${z})` : width), [width]);

  /** Applique le zoom z autour du point d'écran (mx, my), sans rendu React. */
  const apply = useCallback(
    (z: number, mx: number, my: number) => {
      const col = colRef.current;
      const h = hRef.current;
      if (!col || !h) return;
      const v = h.closest<HTMLElement>(".overflow-y-auto");
      const next = clampZoom(z);
      const r0 = col.getBoundingClientRect();
      // Point de la colonne sous les doigts, en proportion de sa taille actuelle.
      const fx = (mx - r0.left) / r0.width;
      const fy = (my - r0.top) / r0.height;
      zoomRef.current = next;
      col.style.width = colWidth(next);
      const r1 = col.getBoundingClientRect();
      h.scrollLeft += r1.left + fx * r1.width - mx;
      if (v) v.scrollTop += r1.top + fy * r1.height - my;
    },
    [colWidth],
  );

  /** Fin d'un geste : l'état React rejoint la valeur appliquée (pastille %, déplacement). */
  const settle = useCallback(() => setZoom(zoomRef.current), []);

  /** Zoom animé (double-toucher, boutons) autour d'un point de l'écran. */
  const zoomTo = useCallback(
    (target: number, mx: number, my: number) => {
      cancelAnimationFrame(anim.current);
      const from = zoomRef.current;
      const to = clampZoom(target);
      if (Math.abs(to - from) < 0.001) return;
      const t0 = performance.now();
      const ease = (t: number) => 1 - Math.pow(1 - t, 3);
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / 300);
        apply(from + (to - from) * ease(t), mx, my);
        if (t < 1) anim.current = requestAnimationFrame(step);
        else settle();
      };
      anim.current = requestAnimationFrame(step);
    },
    [apply, settle],
  );

  useEffect(() => {
    const h = hRef.current;
    if (!h) return;
    let pinch: { d0: number; z0: number } | null = null;
    let frame = 0;
    let lastTap: { t: number; x: number; y: number } | null = null;
    let moved = false;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t: TouchList) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

    const onStart = (e: TouchEvent) => {
      moved = false;
      if (e.touches.length === 2) {
        cancelAnimationFrame(anim.current);
        pinch = { d0: dist(e.touches), z0: zoomRef.current };
      }
    };
    const onMove = (e: TouchEvent) => {
      moved = true;
      if (!pinch || e.touches.length < 2) return;
      e.preventDefault(); // pas de zoom du navigateur (écran noir sur iOS)
      const z = (pinch.z0 * dist(e.touches)) / pinch.d0;
      const m = mid(e.touches);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => apply(z, m.x, m.y));
    };
    const onEnd = (e: TouchEvent) => {
      if (pinch && e.touches.length < 2) {
        pinch = null;
        settle();
        return;
      }
      // Double-toucher : 1× ↔ 2,5× à l'endroit touché.
      if (e.touches.length === 0 && !moved && e.changedTouches.length === 1) {
        const t = e.changedTouches[0];
        const now = performance.now();
        if (lastTap && now - lastTap.t < 300 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30) {
          e.preventDefault();
          zoomTo(zoomRef.current > 1.05 ? 1 : 2.5, t.clientX, t.clientY);
          lastTap = null;
        } else lastTap = { t: now, x: t.clientX, y: t.clientY };
      }
    };
    // Ordinateur : pincement du trackpad / Ctrl + molette.
    let wheelEnd = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      apply(zoomRef.current * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
      clearTimeout(wheelEnd);
      wheelEnd = window.setTimeout(settle, 120);
    };
    const noBrowserZoom = (e: Event) => e.preventDefault(); // Safari iOS
    h.addEventListener("touchstart", onStart, { passive: true });
    h.addEventListener("touchmove", onMove, { passive: false });
    h.addEventListener("touchend", onEnd, { passive: false });
    h.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("gesturestart", noBrowserZoom);
    document.addEventListener("gesturechange", noBrowserZoom);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(anim.current);
      clearTimeout(wheelEnd);
      h.removeEventListener("touchstart", onStart);
      h.removeEventListener("touchmove", onMove);
      h.removeEventListener("touchend", onEnd);
      h.removeEventListener("wheel", onWheel);
      document.removeEventListener("gesturestart", noBrowserZoom);
      document.removeEventListener("gesturechange", noBrowserZoom);
    };
  }, [apply, settle, zoomTo]);

  const center = () => ({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
  const zoomed = zoom > 1.01;

  return (
    <div className="flex min-h-dvh flex-col items-center pb-[calc(4rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]">
      <ZoomSecondary className="sticky top-0 z-20 flex w-full max-w-[880px] items-center justify-between gap-3 px-3 py-3 sm:px-6">
        <button
          type="button"
          onClick={close}
          className="inline-flex h-10 items-center gap-1 rounded-full border border-white/10 bg-[#161616] pl-2.5 pr-4 text-[15px] font-medium text-white shadow-[0_4px_16px_rgba(0,0,0,0.3)] transition-colors hover:bg-[#161616] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <ChevronLeft className="size-5" strokeWidth={2} />
          Retour
        </button>
        <div className="flex min-w-0 flex-1 justify-center">
          <p
            id="viewer-title"
            className="max-w-full truncate rounded-full border border-white/10 bg-[#161616] px-3.5 py-1.5 text-[13px] font-medium text-white/85 shadow-[0_4px_16px_rgba(0,0,0,0.3)]"
          >
            {doc.title}
          </p>
        </div>
        {main ? (
          <DownloadButton
            doc={doc}
            index={main.index}
            label={<span className="hidden sm:inline">Télécharger</span>}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-[#161616] px-4 text-[15px] font-medium text-white shadow-[0_4px_16px_rgba(0,0,0,0.3)] transition-colors hover:bg-[#161616] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          />
        ) : (
          <span className="w-10" />
        )}
      </ZoomSecondary>

      {/* Zone zoomable : défilement horizontal natif quand la page dépasse l'écran. */}
      <div
        ref={hRef}
        data-zoom-nodrag={zoomed ? "" : undefined}
        className="w-full overflow-x-auto overscroll-x-contain px-3 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden"
        style={{ touchAction: "pan-x pan-y" }}
      >
        <div
          ref={colRef}
          className="mx-auto flex flex-col items-center gap-3"
          style={{ width: colWidth(zoom) }}
        >
          <ZoomTarget className="w-full rounded-[10px]" style={{ aspectRatio: String(aspect) }}>
            {thumb.status !== "art" && (
              <div className="zoom-handoff absolute inset-0 overflow-hidden rounded-[10px] bg-white">
                {page1 ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={page1.src} alt="Page 1" draggable={false} className="block size-full" />
                ) : (
                  <Cover doc={doc} />
                )}
              </div>
            )}
          </ZoomTarget>

          {thumb.status === "art" && (
            <ZoomSecondary className="mt-6 text-center text-[14px] text-white/70">
              Aperçu indisponible pour ce format. Téléchargez le fichier pour l&apos;ouvrir.
            </ZoomSecondary>
          )}

          {isPdf && pageCount > 1 && (
            <ZoomSecondary className="flex w-full flex-col items-center gap-3">
              {Array.from({ length: pageCount - 1 }, (_, i) => (
                <PdfPageView key={i} doc={doc} n={i + 2} width="100%" fallbackAspect={aspect} />
              ))}
            </ZoomSecondary>
          )}
        </div>
      </div>

      {thumb.status !== "art" && (
        <ZoomSecondary className="sticky bottom-[calc(16px+env(safe-area-inset-bottom))] z-20 mt-4">
          <div className="flex items-center gap-1 rounded-full border border-white/10 bg-[#161616] p-1 text-white shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
            <button
              type="button"
              onClick={() => zoomTo(zoom - 0.5, center().x, center().y)}
              disabled={!zoomed}
              aria-label="Dézoomer"
              className="grid size-9 place-items-center rounded-full transition-colors hover:bg-white/10 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Minus className="size-4" strokeWidth={2.2} />
            </button>
            <button
              type="button"
              onClick={() => zoomTo(1, center().x, center().y)}
              className="min-w-[56px] rounded-full px-2 py-1.5 text-center text-[13px] font-medium tabular-nums text-white/85 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              aria-label="Revenir à 100 %"
            >
              {Math.round(zoom * 100)} %
            </button>
            <button
              type="button"
              onClick={() => zoomTo(zoom + 0.5, center().x, center().y)}
              disabled={zoom >= MAX_ZOOM}
              aria-label="Zoomer"
              className="grid size-9 place-items-center rounded-full transition-colors hover:bg-white/10 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Plus className="size-4" strokeWidth={2.2} />
            </button>
          </div>
        </ZoomSecondary>
      )}
    </div>
  );
}

/** Page n du PDF, rendue quand elle approche de l'écran (puis servie depuis le cache). */
function PdfPageView({ doc, n, width, fallbackAspect }: { doc: DocumentItem; n: number; width: string; fallbackAspect: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const page = usePdfPage(doc.id, n);

  useEffect(() => {
    const el = ref.current;
    if (!el || page) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          requestPage(doc, n);
          io.disconnect();
        }
      },
      { rootMargin: "1200px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [doc, n, page]);

  return (
    <div
      ref={ref}
      className={`t-skel overflow-hidden rounded-[10px] bg-white ${page ? "is-revealed" : ""}`}
      style={{ width, aspectRatio: String(page?.aspect ?? fallbackAspect) }}
    >
      <div className="t-skel-skeleton is-pulsing bg-[#1b1b1b]">
        <div className="size-full bg-white/5" />
      </div>
      <div className="t-skel-content">
        {page && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={page.src} alt={`Page ${n}`} draggable={false} className="block size-full" />
        )}
      </div>
    </div>
  );
}
