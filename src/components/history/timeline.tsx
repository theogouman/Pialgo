"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { animate } from "motion";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { ArrowUp, Check, ChevronDown, ChevronsDown, Sparkles } from "lucide-react";
import type { HistoryItem } from "@/lib/history-types";
import type { DocumentItem } from "@/components/documents/types";
import { pruneCache } from "@/components/documents/file-cache";
import { SHEET_BACKDROP, SHEET_CONTENT } from "@/components/documents/document-zoom-layer";
import { PageHeader } from "@/components/page-header";
import { ZoomPresentation, ZoomProvider, ZoomSource, useZoom } from "@/components/zoom/zoom";
import { cn } from "@/lib/utils";
import { EventCardFace } from "./event-card";
import { EventDetail } from "./event-detail";
import { loadBody } from "./history-store";
import { agoLabel, buildRows, longDate, shortDate, themeColor, type TimelineRow } from "./theme-ui";
import { usePager } from "./use-pager";
import { pendingDocument } from "./event-detail";
import { findByParam, getParam } from "@/lib/url-state";
import { useUrlSync } from "@/lib/use-url-sync";

/** Espace réservé en haut (capsule du mois) ; une rangée = une demi-hauteur d'écran. */
const TOP = 72;
const PAGE_H = `calc(100dvh - ${TOP}px - 8px)`;
const normId = (id: string) => id.replace(/-/g, "").toLowerCase();

export function Timeline({ items, documents }: { items: HistoryItem[]; documents: DocumentItem[] }) {
  return (
    <ZoomProvider>
      <TimelineInner items={items} documents={documents} />
    </ZoomProvider>
  );
}

type Period = { month: string; first: number; count: number; colors: string[] };

function TimelineInner({ items, documents }: { items: HistoryItem[]; documents: DocumentItem[] }) {
  const zoom = useZoom();
  const reduce = !!useReducedMotion();
  const rows = useMemo(() => buildRows(items), [items]);
  const periods = useMemo<Period[]>(() => {
    const out: Period[] = [];
    for (const r of rows) {
      const last = out[out.length - 1];
      const color = themeColor(r.item.theme);
      if (last && last.month === r.month) {
        last.count++;
        if (!last.colors.includes(color)) last.colors.push(color);
      } else out.push({ month: r.month, first: r.index, count: 1, colors: [color] });
    }
    return out;
  }, [rows]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const byNorm = useMemo(() => new Map(items.map((i) => [normId(i.id), i])), [items]);
  const docsById = useMemo(() => new Map(documents.map((d) => [normId(d.id), d])), [documents]);
  const [focus, setFocus] = useState(0);
  const rowEls = useRef(new Map<number, HTMLElement>());
  const originRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);

  /** Points d'arrêt : haut de page, chaque paire de cartes, l'origine. */
  const getPoints = useCallback(() => {
    const top = (el: Element) => el.getBoundingClientRect().top + window.scrollY - TOP;
    const pts = [0];
    rowEls.current.forEach((el, i) => {
      if (i % 2 === 0) pts.push(top(el));
    });
    if (originRef.current) pts.push(top(originRef.current));
    return pts.sort((a, b) => a - b);
  }, []);
  const pager = usePager(getPoints, reduce);

  /** Saut lointain : fondu flouté au lieu d'un long défilement qui fatigue les yeux. */
  const jumpTo = useCallback(
    (y: number) => {
      const veil = veilRef.current;
      if (reduce || !veil || Math.abs(y - window.scrollY) < window.innerHeight * 1.6) {
        pager.glideTo(y);
        return;
      }
      pager.stop();
      veil.style.pointerEvents = "auto";
      void animate(veil, { opacity: 1 }, { duration: 0.2, ease: "easeOut" }).finished.then(() => {
        window.scrollTo(0, y);
        requestAnimationFrame(() => {
          void animate(veil, { opacity: 0 }, { duration: 0.38, ease: [0.22, 1, 0.36, 1] }).finished.then(() => {
            veil.style.pointerEvents = "none";
          });
        });
      });
    },
    [pager, reduce],
  );
  const pairTop = useCallback(
    (index: number) => {
      const el = rowEls.current.get(index - (index % 2));
      return el ? el.getBoundingClientRect().top + window.scrollY - TOP : 0;
    },
    [],
  );

  /** Haut d'une rangée précise (début d'une période). */
  const rowTop = useCallback((index: number) => {
    const el = rowEls.current.get(index);
    return el ? el.getBoundingClientRect().top + window.scrollY - TOP : 0;
  }, []);

  // ?h=<décision> suit la décision ouverte.
  useUrlSync("h", zoom.activeId);

  // Lien profond ?h=<décision>[&d=<document>] : la frise rejoint la carte, l'ouvre, puis
  // (si ?d) ouvre le document par-dessus, avec « ‹ Décision » pour revenir.
  useEffect(() => {
    const h = getParam("h");
    const target = findByParam(items, h);
    if (!target) return;
    const d = getParam("d");
    if (d) pendingDocument.set(normId(target.id), d);
    void loadBody(target).catch(() => {});
    const index = rows.findIndex((r) => r.item.id === target.id);
    window.scrollTo(0, Math.max(0, rowTop(index) - 120));
    const t = setTimeout(() => zoom.open(target.id), 420);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  /** Mention d'un autre événement : on referme, on rejoint sa carte, on l'ouvre. */
  const openEvent = useCallback(
    (id: string) => {
      const target = byNorm.get(normId(id));
      if (!target) return;
      const index = rows.findIndex((r) => r.item.id === target.id);
      zoom.close();
      setTimeout(() => {
        jumpTo(pairTop(index));
        setTimeout(() => zoom.open(target.id), reduce ? 50 : 900);
      }, 480);
    },
    [byNorm, rows, zoom, reduce, jumpTo, pairTop],
  );
  const eventTitle = useCallback((id: string) => byNorm.get(normId(id))?.title ?? null, [byNorm]);

  const first = items[items.length - 1];
  const last = items[0];

  return (
    <>
      <div>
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
            <span className="rounded-full border border-line bg-white/80 px-3 py-1.5 font-medium">{items.length} moments</span>
            {first?.date && last?.date && (
              <span className="rounded-full border border-line bg-white/80 px-3 py-1.5 tabular-nums">
                {shortDate(first.date)} → {shortDate(last.date)}
              </span>
            )}
          </motion.div>
        )}
        <button
          type="button"
          onClick={() => pager.go(1)}
          className="mx-auto mt-6 flex size-10 items-center justify-center rounded-full text-mute transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mute/50"
          aria-label="Commencer la lecture"
        >
          <motion.span animate={reduce ? {} : { y: [0, 4, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}>
            <ChevronsDown className="size-5" strokeWidth={1.6} />
          </motion.span>
        </button>
      </div>

      {/* Fondu haut : la carte précédente s'efface sous la capsule au lieu d'être coupée net. */}
      <TopFade />
      <PeriodCapsule
        rows={rows}
        periods={periods}
        focus={focus}
        onPick={(p) => jumpTo(rowTop(p.first))}
      />

      <div ref={listRef} className="relative mx-auto mt-4 w-full max-w-[680px]">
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
      </div>

      <Origin
        register={(el) => {
          originRef.current = el;
        }}
        date={first?.date ?? null} count={items.length} onTop={() => jumpTo(0)} />
      <BackToTop onTop={() => jumpTo(0)} />

      {/* Voile du saut lointain */}
      <div ref={veilRef} aria-hidden className="pointer-events-none fixed inset-0 z-40 bg-canvas/70 opacity-0 backdrop-blur-xl" />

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
        dragStyle="sheet"
        openStyle="sheet"
        handoff
        backdropClassName={SHEET_BACKDROP}
        contentClassName={SHEET_CONTENT}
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

/** Une rangée = une carte compacte (le mois s'affiche au-dessus de sa première carte). */
function Row({ row, register, onOpen }: { row: TimelineRow; register: (el: HTMLElement | null) => void; onOpen: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  // Cartes à l'écran nettes ; celles qui entrent ou sortent : en retrait (tokens beUI).
  const band = [0.02, 0.14, 0.9, 0.99];
  const opacity = useTransform(scrollYProgress, band, [0.35, 1, 1, 0.35]);
  const scale = useTransform(scrollYProgress, band, [0.96, 1, 1, 0.96]);
  const dot = useTransform(scrollYProgress, band, [0.6, 1, 1, 0.6]);

  return (
    <div
      ref={(el) => {
        ref.current = el;
        register(el);
      }}
      data-index={row.index}
      className="relative pb-5"
    >
      {row.monthStart && (
        <div className="grid grid-cols-[40px_1fr] pb-2 pt-3 sm:grid-cols-[56px_1fr]">
          <span />
          <span className="pl-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink">{row.month}</span>
        </div>
      )}
      <div className="grid grid-cols-[40px_1fr] items-center sm:grid-cols-[56px_1fr]">
        <div className="relative flex items-center justify-center">
          <Dot monthStart={row.monthStart} color={themeColor(row.item.theme)} scale={reduce ? undefined : dot} />
        </div>
        <motion.button
          type="button"
          onPointerDown={() => void loadBody(row.item).catch(() => {})}
          onClick={onOpen}
          style={reduce ? undefined : { opacity, scale }}
          whileTap={reduce ? undefined : { scale: 0.98 }}
          className="block min-w-0 w-full rounded-[20px] text-left outline-none focus-visible:ring-2 focus-visible:ring-mute/50 focus-visible:ring-offset-2"
          aria-label={`Lire : ${row.item.title}, ${shortDate(row.item.date)}`}
        >
          <ZoomSource id={row.item.id} className="rounded-[20px] bg-white">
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

/** Fin de la frise : l'origine du projet, en grand, centrée. */
function Origin({
  register,
  date,
  count,
  onTop,
}: {
  register: (el: HTMLDivElement | null) => void;
  date: string | null;
  count: number;
  onTop: () => void;
}) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const rise = useTransform(scrollYProgress, [0, 1], [40, 0]);
  const fade = useTransform(scrollYProgress, [0.3, 1], [0, 1]);
  const halo = useTransform(scrollYProgress, [0.4, 1], [0.6, 1]);
  return (
    <div
      ref={(el) => {
        ref.current = el;
        register(el);
      }}
      className="relative mx-auto flex w-full max-w-[680px] flex-col items-center justify-center px-4 text-center"
      style={{ minHeight: PAGE_H }}
    >
      <motion.div style={reduce ? undefined : { y: rise, opacity: fade }} className="flex flex-col items-center">
        <motion.span style={reduce ? undefined : { scale: halo }} className="relative grid size-[88px] place-items-center">
          <span className="absolute inset-0 rounded-full bg-ink/[0.06]" />
          <span className="absolute inset-[10px] rounded-full bg-ink/[0.08]" />
          <span className="relative grid size-[60px] place-items-center rounded-full bg-ink text-white shadow-[0_14px_30px_-12px_rgba(20,20,20,0.6)]">
            <Sparkles className="size-6" strokeWidth={1.8} />
          </span>
        </motion.span>
        <p className="mt-7 text-[12px] font-semibold uppercase tracking-[0.18em] text-mute">{date ? longDate(date) : "Au commencement"}</p>
        <h2 className="mt-3 text-[40px] font-semibold leading-none tracking-[-0.035em] text-ink sm:text-[52px]">L’origine</h2>
        <p className="mt-5 max-w-md text-[17px] leading-relaxed text-ink-soft">
          Tout commence ici{date ? `, ${agoLabel(date)}` : ""}. {count} moments plus tard, la suite de l’histoire s’écrira au fil des décisions.
        </p>
        <button
          type="button"
          onClick={onTop}
          className="mt-9 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[15px] font-medium text-white shadow-[0_10px_24px_-12px_rgba(20,20,20,0.6)] transition-transform active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mute/50 focus-visible:ring-offset-2"
        >
          <ArrowUp className="size-4" strokeWidth={2.2} />
          Revenir au début
        </button>
      </motion.div>
    </div>
  );
}

/**
 * Retour au début : cercle discret en bas à droite sur mobile ; sur ordinateur, bouton
 * complet à droite de la frise (hors de la grille, pour ne rien masquer).
 */
function BackToTop({ onTop }: { onTop: () => void }) {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const [shown, setShown] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => {
    const origin = document.documentElement.scrollHeight - window.innerHeight * 1.3;
    setShown(y > window.innerHeight * 0.9 && y < origin);
  });
  const motionProps = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: 14, scale: 0.9, filter: "blur(6px)" },
        animate: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" },
        exit: { opacity: 0, y: 10, scale: 0.94, filter: "blur(4px)" },
        transition: { type: "spring" as const, visualDuration: 0.45, bounce: 0.12 },
      };
  return (
    <AnimatePresence>
      {shown && (
        <motion.button
          key="top"
          type="button"
          onClick={onTop}
          {...motionProps}
          whileTap={reduce ? undefined : { scale: 0.94 }}
          aria-label="Revenir au début"
          className="fixed bottom-[calc(20px+env(safe-area-inset-bottom))] right-5 z-30 grid size-12 place-items-center rounded-full border border-line bg-white/90 text-ink shadow-[0_1px_2px_rgba(20,20,20,0.06),0_12px_28px_-12px_rgba(20,20,20,0.35)] backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mute/50 lg:bottom-10 lg:left-[calc(50%+340px+28px)] lg:right-auto lg:flex lg:h-11 lg:w-auto lg:gap-2 lg:px-4 lg:text-[14px] lg:font-medium"
        >
          <ArrowUp className="size-[18px]" strokeWidth={2.2} />
          <span className="hidden lg:inline">Revenir au début</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/**
 * Capsule de la période en cours (« Text states swap », transitions.dev). Un toucher la
 * déploie en verre dépoli : liste des périodes avec leurs pastilles de thème ; un choix
 * la referme aussitôt et amène à la période.
 */
function PeriodCapsule({
  rows,
  periods,
  focus,
  onPick,
}: {
  rows: TimelineRow[];
  periods: Period[];
  focus: number;
  onPick: (p: Period) => void;
}) {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setVisible(y > 260));
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const row = rows[focus];
  if (!row) return null;
  const current = periods.find((p) => p.month === row.month);
  const swap = reduce
    ? {}
    : {
        initial: { opacity: 0, y: 4, filter: "blur(2px)" },
        animate: { opacity: 1, y: 0, filter: "blur(0px)" },
        exit: { opacity: 0, y: -4, filter: "blur(2px)" },
        transition: { duration: 0.15, ease: "easeInOut" as const },
      };
  const morph = reduce ? { duration: 0 } : { type: "spring" as const, visualDuration: 0.42, bounce: 0.1 };

  return (
    <>
      {open && <div data-pager-ignore className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden />}
      <AnimatePresence>
        {(visible || open) && (
          <motion.div
            data-pager-ignore
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98, filter: "blur(4px)" }}
            transition={{ type: "spring", visualDuration: 0.3, bounce: 0.15 }}
            className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-40 flex justify-center px-4"
          >
            <motion.div
              layout
              transition={morph}
              style={{ borderRadius: open ? 24 : 20 }}
              className={cn(
                "pointer-events-auto overflow-hidden border shadow-[0_1px_3px_rgba(20,20,20,0.06),0_18px_44px_-16px_rgba(20,20,20,0.28)] backdrop-blur-2xl backdrop-saturate-150",
                open ? "w-full max-w-[340px] border-black/[0.06] bg-white/[0.98]" : "border-line bg-white/95",
              )}
            >
              {!open ? (
                <motion.button
                  layout="position"
                  type="button"
                  onClick={() => setOpen(true)}
                  aria-haspopup="listbox"
                  aria-expanded={false}
                  aria-label={`Période : ${row.month}. Changer de période`}
                  className="inline-flex items-center gap-2.5 py-2 pl-3 pr-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-mute/50"
                >
                  <span className="size-2 rounded-full" style={{ background: themeColor(row.item.theme) }} />
                  <span className="relative inline-grid overflow-hidden font-semibold text-ink">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={row.month} {...swap} className="col-start-1 row-start-1 whitespace-nowrap">
                        {row.month}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                  <span className="tabular-nums text-mute">
                    {focus + 1}/{rows.length}
                  </span>
                  <ChevronDown className="size-3.5 text-mute" strokeWidth={2.2} />
                </motion.button>
              ) : (
                <motion.div
                  layout="position"
                  initial={reduce ? false : { opacity: 0, filter: "blur(4px)" }}
                  animate={{ opacity: 1, filter: "blur(0px)" }}
                  transition={{ duration: 0.25, delay: 0.06 }}
                  className="p-2"
                >
                  <div className="flex items-center justify-between px-3 pb-1.5 pt-2">
                    <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-mute">Aller à une période</p>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="rounded-full px-2 py-0.5 text-[13px] font-medium text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mute/50"
                    >
                      Fermer
                    </button>
                  </div>
                  <ul role="listbox" aria-label="Périodes" className="max-h-[60dvh] overflow-y-auto">
                    {periods.map((p, i) => {
                      const active = p === current;
                      return (
                        <motion.li
                          key={p.month}
                          initial={reduce ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ type: "spring", visualDuration: 0.35, bounce: 0, delay: 0.05 + i * 0.03 }}
                        >
                          <button
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              setOpen(false); // le menu se referme aussitôt…
                              onPick(p); // …et la frise rejoint la période
                            }}
                            className={cn(
                              "flex w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left outline-none transition-colors focus-visible:bg-white/80",
                              active ? "bg-white/90" : "hover:bg-white/60",
                            )}
                          >
                            <span className="flex w-10 shrink-0 -space-x-1">
                              {p.colors.slice(0, 4).map((c) => (
                                <span key={c} className="size-2.5 rounded-full ring-2 ring-white" style={{ background: c }} />
                              ))}
                            </span>
                            <span className="flex-1 text-[15px] font-medium text-ink">{p.month}</span>
                            <span className="text-[13px] tabular-nums text-mute">
                              {p.count} moment{p.count > 1 ? "s" : ""}
                            </span>
                            <span className="grid size-4 place-items-center">{active && <Check className="size-4 text-ink" strokeWidth={2.4} />}</span>
                          </button>
                        </motion.li>
                      );
                    })}
                  </ul>
                </motion.div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * Bande du haut : invisible en haut de page (la navigation garde un fond uni), elle
 * apparaît une fois l'en-tête dépassé pour que les cartes passent sous la capsule.
 */
function TopFade() {
  const { scrollY } = useScroll();
  const opacity = useTransform(scrollY, [140, 240], [0, 1]);
  return (
    <motion.div
      aria-hidden
      style={{
        opacity,
        background: "linear-gradient(180deg, var(--color-canvas) 0px, var(--color-canvas) 58px, color-mix(in srgb, var(--color-canvas) 0%, transparent) 84px)",
      }}
      className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[84px]"
    />
  );
}
