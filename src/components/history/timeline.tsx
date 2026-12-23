"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { ChevronsDown, Sparkles } from "lucide-react";
import type { HistoryItem } from "@/lib/history-types";
import type { DocumentItem } from "@/components/documents/types";
import { pruneCache } from "@/components/documents/file-cache";
import { PageHeader } from "@/components/page-header";
import { ZoomPresentation, ZoomProvider, ZoomSource, useZoom } from "@/components/zoom/zoom";
import { EventCardFace } from "./event-card";
import { EventDetail } from "./event-detail";
import { loadBody } from "./history-store";
import { agoLabel, buildRows, shortDate, themeColor, type TimelineRow } from "./theme-ui";

/** Espace réservé en haut (capsule du mois) ; une rangée = une demi-hauteur d'écran. */
const TOP = 72;
const ROW_H = `calc((100dvh - ${TOP}px - 8px) / 2)`;
const sheetPageColor = () => (window.matchMedia("(min-width: 640px)").matches ? null : "#ffffff");
const normId = (id: string) => id.replace(/-/g, "").toLowerCase();

export function Timeline({ items, documents }: { items: HistoryItem[]; documents: DocumentItem[] }) {
  return (
    <ZoomProvider>
      <TimelineInner items={items} documents={documents} />
    </ZoomProvider>
  );
}

function TimelineInner({ items, documents }: { items: HistoryItem[]; documents: DocumentItem[] }) {
  const zoom = useZoom();
  const reduce = useReducedMotion();
  const rows = useMemo(() => buildRows(items), [items]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const byNorm = useMemo(() => new Map(items.map((i) => [normId(i.id), i])), [items]);
  const docsById = useMemo(() => new Map(documents.map((d) => [normId(d.id), d])), [documents]);
  const [focus, setFocus] = useState(0);
  const rowEls = useRef(new Map<number, HTMLElement>());
  const listRef = useRef<HTMLDivElement>(null);

  // Défilement verrouillé par paires : actif seulement sur cette page.
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("tl-snap");
    html.style.setProperty("--tl-top", `${TOP}px`);
    return () => {
      html.classList.remove("tl-snap");
      html.style.removeProperty("--tl-top");
    };
  }, []);

  // Purge des contenus d'événements modifiés ou supprimés.
  useEffect(() => {
    const t = setTimeout(() => void pruneCache(items, ["history"]), 3000);
    return () => clearTimeout(t);
  }, [items]);

  // Rangée « en lecture » : la plus haute visible sous la capsule.
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).map((e) => Number((e.target as HTMLElement).dataset.index));
        if (visible.length) setFocus(Math.min(...visible));
      },
      { rootMargin: `-${TOP + 4}px 0px -55% 0px` },
    );
    rowEls.current.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [rows]);

  // Le contenu des cartes à l'écran est préchargé : l'ouverture est instantanée.
  useEffect(() => {
    for (const r of [rows[focus], rows[focus + 1]]) if (r) void loadBody(r.item).catch(() => {});
  }, [focus, rows]);

  /** Mention d'un autre événement : on referme, on rejoint sa carte dans la frise, on l'ouvre. */
  const openEvent = useCallback(
    (id: string) => {
      const target = byNorm.get(normId(id));
      if (!target) return;
      const index = rows.findIndex((r) => r.item.id === target.id);
      zoom.close();
      setTimeout(() => {
        const anchor = rowEls.current.get(index - (index % 2));
        if (anchor) window.scrollTo({ top: anchor.getBoundingClientRect().top + window.scrollY - TOP, behavior: reduce ? "auto" : "smooth" });
        setTimeout(() => zoom.open(target.id), reduce ? 50 : 750);
      }, 480);
    },
    [byNorm, rows, zoom, reduce],
  );
  const eventTitle = useCallback((id: string) => byNorm.get(normId(id))?.title ?? null, [byNorm]);

  const first = items[items.length - 1];
  const last = items[0];

  return (
    <>
      <div style={{ scrollSnapAlign: "start" }}>
        <PageHeader
          title="Historique"
          subtitle="Les moments clés de la SCI, expliqués simplement. Faites glisser vers le haut pour remonter le temps."
        />
        {items.length > 0 && (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 8, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ type: "spring", visualDuration: 0.55, bounce: 0.1, delay: 0.14 }}
            className="mt-6 flex flex-wrap items-center gap-2 px-1 text-[13px] text-ink-soft"
          >
            <span className="rounded-full border border-line bg-white/80 px-3 py-1.5 font-medium">
              {items.length} moments
            </span>
            {first?.date && last?.date && (
              <span className="rounded-full border border-line bg-white/80 px-3 py-1.5 tabular-nums">
                {shortDate(first.date)} → {shortDate(last.date)}
              </span>
            )}
          </motion.div>
        )}
        <div className="flex justify-center py-8 text-mute" aria-hidden>
          <motion.span animate={reduce ? {} : { y: [0, 4, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}>
            <ChevronsDown className="size-5" strokeWidth={1.6} />
          </motion.span>
        </div>
      </div>

      {/* Fondu haut : la carte précédente s'efface sous la capsule au lieu d'être coupée net. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[84px]"
        style={{ background: "linear-gradient(180deg, var(--color-canvas) 30%, color-mix(in srgb, var(--color-canvas) 0%, transparent))" }}
      />
      <MonthCapsule rows={rows} focus={focus} />

      <div ref={listRef} className="relative mx-auto w-full max-w-[680px]">
        <Rail listRef={listRef} />
        {rows.map((row) => (
          <Row
            key={row.item.id}
            row={row}
            register={(el) => {
              if (el) rowEls.current.set(row.index, el);
              else rowEls.current.delete(row.index);
            }}
            onOpen={() => zoom.open(row.item.id)}
          />
        ))}
        <Origin pairStart={rows.length % 2 === 0} date={first?.date ?? null} />
      </div>

      <ZoomPresentation
        labelledBy="event-title"
        getMeta={() => ({ aspect: 1 })}
        renderObject={() => null}
        renderOverlay={(id) => {
          const item = byId.get(id);
          return item ? <EventCardFace item={item} fade /> : null;
        }}
        objectBehind
        objectClassName="bg-white"
        overlayFit="source"
        pageColor={sheetPageColor}
        contentClassName="flex min-h-full items-stretch justify-center sm:items-start sm:px-6 sm:py-14"
        panelClassName="w-full sm:max-w-[680px]"
      >
        {(id) => {
          const item = byId.get(id);
          return item ? (
            <EventDetail item={item} documents={documents} docsById={docsById} eventTitle={eventTitle} openEvent={openEvent} />
          ) : null;
        }}
      </ZoomPresentation>
    </>
  );
}

/** Ligne du temps : trait de fond + trait d'encre qui se remplit en remontant le temps. */
function Rail({ listRef }: { listRef: React.RefObject<HTMLDivElement | null> }) {
  const { scrollYProgress } = useScroll({ target: listRef, offset: ["start 45%", "end 45%"] });
  return (
    <div aria-hidden className="pointer-events-none absolute bottom-0 left-[19px] top-0 w-[2px] sm:left-[27px]">
      <div className="absolute inset-0 rounded-full bg-ink/12" />
      <motion.div className="absolute inset-0 origin-top rounded-full bg-ink/70" style={{ scaleY: scrollYProgress }} />
    </div>
  );
}

/** Une rangée = une demi-hauteur d'écran ; une paire de rangées par « page » de lecture. */
function Row({ row, register, onOpen }: { row: TimelineRow; register: (el: HTMLElement | null) => void; onOpen: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  // Bande de lecture (les deux cartes à l'écran) nette ; avant/après : en retrait (tokens beUI).
  const band = [0.1, 0.28, 0.67, 0.88];
  const opacity = useTransform(scrollYProgress, band, [0.35, 1, 1, 0.35]);
  const scale = useTransform(scrollYProgress, band, [0.95, 1, 1, 0.95]);
  const dot = useTransform(scrollYProgress, band, [0.6, 1, 1, 0.6]);
  const color = themeColor(row.item.theme);
  const even = row.index % 2 === 0;

  return (
    <div
      ref={(el) => {
        ref.current = el;
        register(el);
      }}
      data-index={row.index}
      className="relative grid grid-cols-[40px_1fr] sm:grid-cols-[56px_1fr]"
      style={{
        height: ROW_H,
        // Un glissement s'arrête au plus deux cartes plus loin.
        scrollSnapAlign: even ? "start" : undefined,
        scrollSnapStop: even ? "always" : undefined,
      }}
    >
      <div className="relative flex items-center justify-center">
        <Dot monthStart={row.monthStart} color={color} scale={reduce ? undefined : dot} />
      </div>
      <div className="flex min-w-0 flex-col justify-center py-2 pr-1">
        <div className="mb-1.5 flex h-5 items-center gap-2 pl-1 text-[12px]">
          {row.monthStart ? (
            <span className="font-semibold uppercase tracking-[0.12em] text-ink">{row.month}</span>
          ) : row.gap ? (
            <span className="text-mute">{row.gap}</span>
          ) : null}
        </div>
        <motion.button
          type="button"
          onPointerDown={() => void loadBody(row.item).catch(() => {})}
          onClick={onOpen}
          style={reduce ? undefined : { opacity, scale }}
          whileTap={reduce ? undefined : { scale: 0.98 }}
          className="block max-h-[280px] min-h-0 w-full flex-1 sm:max-h-[240px] rounded-[24px] text-left outline-none focus-visible:ring-2 focus-visible:ring-mute/50 focus-visible:ring-offset-2"
          aria-label={`Lire : ${row.item.title}, ${shortDate(row.item.date)}`}
        >
          <ZoomSource id={row.item.id} className="h-full rounded-[24px] bg-white">
            <EventCardFace item={row.item} />
          </ZoomSource>
        </motion.button>
      </div>
    </div>
  );
}

/** Boule de la frise ; plus grande et cerclée au début de chaque mois (époque). */
function Dot({ monthStart, color, scale }: { monthStart: boolean; color: string; scale?: MotionValue<number> }) {
  return (
    <motion.span
      style={{ scale }}
      className={`relative z-10 grid place-items-center rounded-full bg-canvas ${monthStart ? "size-[22px]" : "size-[14px]"}`}
    >
      <span
        className={`rounded-full ${monthStart ? "size-[14px] ring-[3px] ring-white" : "size-[8px]"}`}
        style={{ background: color, boxShadow: monthStart ? `0 0 0 4px color-mix(in srgb, ${color} 22%, transparent)` : undefined }}
      />
    </motion.span>
  );
}

/** Fin de la frise : l'origine du projet. */
function Origin({ pairStart, date }: { pairStart: boolean; date: string | null }) {
  return (
    <>
      <div
        className="relative grid grid-cols-[40px_1fr] sm:grid-cols-[56px_1fr]"
        style={{ height: ROW_H, scrollSnapAlign: pairStart ? "start" : undefined, scrollSnapStop: pairStart ? "always" : undefined }}
      >
        <div className="relative flex items-start justify-center pt-8">
          <span className="relative z-10 grid size-[26px] place-items-center rounded-full bg-ink text-white shadow-[0_0_0_6px_var(--color-canvas)]">
            <Sparkles className="size-3.5" strokeWidth={2} />
          </span>
        </div>
        <div className="pt-8 pl-1">
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink">L’origine</p>
          <p className="mt-1 max-w-sm text-[15px] leading-relaxed text-ink-soft">
            Tout commence ici{date ? `, ${agoLabel(date)}` : ""}. La suite de l’histoire s’écrira au fil des décisions.
          </p>
        </div>
      </div>
      {pairStart && <div style={{ height: ROW_H }} aria-hidden />}
    </>
  );
}

/** Capsule du mois en cours de lecture (« Text states swap », transitions.dev). */
function MonthCapsule({ rows, focus }: { rows: TimelineRow[]; focus: number }) {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const [visible, setVisible] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setVisible(y > 260));
  const row = rows[focus];
  if (!row) return null;
  const swap = reduce
    ? {}
    : {
        initial: { opacity: 0, y: 4, filter: "blur(2px)" },
        animate: { opacity: 1, y: 0, filter: "blur(0px)" },
        exit: { opacity: 0, y: -4, filter: "blur(2px)" },
        transition: { duration: 0.15, ease: "easeInOut" as const },
      };
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98, filter: "blur(4px)" }}
          transition={{ type: "spring", visualDuration: 0.3, bounce: 0.15 }}
          className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-30 flex justify-center"
        >
          <div
            aria-live="polite"
            className="inline-flex items-center gap-2.5 rounded-full border border-line bg-white/90 py-2 pl-3 pr-3.5 text-[13px] shadow-[0_1px_2px_rgba(20,20,20,0.05),0_10px_30px_-12px_rgba(20,20,20,0.25)] backdrop-blur-xl"
          >
            <span className="size-2 rounded-full" style={{ background: themeColor(row.item.theme) }} />
            <span className="relative inline-grid overflow-hidden font-semibold text-ink">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={row.month} {...swap} className="col-start-1 row-start-1 whitespace-nowrap">
                  {row.month}
                </motion.span>
              </AnimatePresence>
            </span>
            <span className="text-mute tabular-nums">
              {focus + 1}/{rows.length}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
