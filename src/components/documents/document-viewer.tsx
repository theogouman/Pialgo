"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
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
  // Le zoom change la largeur réelle de la colonne : le défilement natif (vertical et
  // horizontal) sert ensuite à se déplacer. Pendant le pincement, une transformation
  // donne le retour visuel ; à la fin, on valide la largeur et on recale le défilement
  // pour que le point sous les doigts ne bouge pas.
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const hRef = useRef<HTMLDivElement>(null);
  const colRef = useRef<HTMLDivElement>(null);
  const pending = useRef<{ px: number; py: number; r: number; mx: number; my: number } | null>(null);

  const commit = useCallback((target: number, mx: number, my: number, fromScale = 1) => {
    const col = colRef.current;
    if (!col) return;
    const z0 = zoomRef.current;
    const next = clampZoom(target);
    const rect = col.getBoundingClientRect(); // inclut l'échelle visuelle en cours
    // Point de la colonne (non agrandie) sous les doigts.
    const px = (mx - rect.left) / fromScale;
    const py = (my - rect.top) / fromScale;
    pending.current = { px, py, r: next / z0, mx, my };
    zoomRef.current = next;
    setZoom(next);
  }, []);

  // Après la nouvelle mise en page : on retire l'échelle visuelle et on recale le défilement.
  useLayoutEffect(() => {
    const col = colRef.current;
    const h = hRef.current;
    // Défileur vertical de la visionneuse (le conteneur de l'overlay).
    const v = h?.parentElement?.closest<HTMLElement>(".overflow-y-auto") ?? null;
    const pend = pending.current;
    if (!col) return;
    col.style.transition = "";
    col.style.transform = "";
    if (!pend || !h || !v) return;
    pending.current = null;
    const rect = col.getBoundingClientRect();
    h.scrollLeft += rect.left + pend.px * pend.r - pend.mx;
    v.scrollTop += rect.top + pend.py * pend.r - pend.my;
  }, [zoom]);

  /** Zoom animé (double-toucher, boutons) autour d'un point de l'écran. */
  const zoomTo = useCallback(
    (target: number, mx: number, my: number) => {
      const col = colRef.current;
      if (!col) return;
      const next = clampZoom(target);
      if (next === zoomRef.current) return;
      const rect = col.getBoundingClientRect();
      const r = next / zoomRef.current;
      col.style.transformOrigin = `${mx - rect.left}px ${my - rect.top}px`;
      col.style.transition = `transform 280ms ${EASE}`;
      col.style.transform = `scale(${r})`;
      setTimeout(() => {
        col.style.transition = "none";
        commit(next, mx, my, r);
      }, 280);
    },
    [commit],
  );

  useEffect(() => {
    const h = hRef.current;
    const col = colRef.current;
    if (!h || !col) return;
    let pinch: { d0: number; ox: number; oy: number; s: number; mx: number; my: number } | null = null;
    let lastTap: { t: number; x: number; y: number } | null = null;
    let moved = false;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    const onStart = (e: TouchEvent) => {
      moved = false;
      if (e.touches.length === 2) {
        const rect = col.getBoundingClientRect();
        const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        pinch = { d0: dist(e.touches), ox: mx - rect.left, oy: my - rect.top, s: 1, mx, my };
        col.style.transition = "none";
        col.style.transformOrigin = `${pinch.ox}px ${pinch.oy}px`;
      }
    };
    const onMove = (e: TouchEvent) => {
      moved = true;
      if (!pinch || e.touches.length < 2) return;
      e.preventDefault(); // pas de zoom du navigateur (écran noir sur iOS)
      const raw = (zoomRef.current * dist(e.touches)) / pinch.d0;
      // Résistance douce au-delà des bornes.
      const z = raw > MAX_ZOOM ? MAX_ZOOM + (raw - MAX_ZOOM) * 0.25 : raw < MIN_ZOOM ? MIN_ZOOM - (MIN_ZOOM - raw) * 0.4 : raw;
      pinch.s = z / zoomRef.current;
      col.style.transform = `scale(${pinch.s})`;
    };
    const onEnd = (e: TouchEvent) => {
      if (pinch && e.touches.length < 2) {
        const p = pinch;
        pinch = null;
        const target = clampZoom(zoomRef.current * p.s);
        if (Math.abs(target - zoomRef.current) < 0.01) {
          col.style.transition = `transform 220ms ${EASE}`;
          col.style.transform = "";
          return;
        }
        commit(target, p.mx, p.my, p.s);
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
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      commit(zoomRef.current * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    };
    const noBrowserZoom = (e: Event) => e.preventDefault(); // Safari iOS
    h.addEventListener("touchstart", onStart, { passive: true });
    h.addEventListener("touchmove", onMove, { passive: false });
    h.addEventListener("touchend", onEnd, { passive: false });
    h.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("gesturestart", noBrowserZoom);
    document.addEventListener("gesturechange", noBrowserZoom);
    return () => {
      h.removeEventListener("touchstart", onStart);
      h.removeEventListener("touchmove", onMove);
      h.removeEventListener("touchend", onEnd);
      h.removeEventListener("wheel", onWheel);
      document.removeEventListener("gesturestart", noBrowserZoom);
      document.removeEventListener("gesturechange", noBrowserZoom);
    };
  }, [commit, zoomTo]);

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
          style={{ width: zoomed ? `calc(${width} * ${zoom})` : width }}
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
