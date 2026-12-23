"use client";

import { useCallback, useEffect, useRef } from "react";
import { animate, type AnimationPlaybackControls } from "motion";
import { zoomOpen } from "@/components/zoom/engine";

/**
 * Pagination verticale « douce » de la frise, à la place du scroll-snap natif (dont la
 * vitesse n'est pas réglable) :
 *  - doigt : la page suit le doigt, puis un ressort amène à la paire suivante (une seule
 *    par geste) en reprenant la vitesse du doigt ;
 *  - molette / trackpad : un geste = une paire, l'inertie est ignorée ;
 *  - clavier : flèches, Page préc./suiv., Origine.
 * Ressort « glide » de beUI (120 / 24) : départ souple, arrivée sans rebond.
 */
const GLIDE = { type: "spring", stiffness: 120, damping: 24, mass: 1, restDelta: 0.5, restSpeed: 8 } as const;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function blocked(target: EventTarget | null) {
  if (zoomOpen()) return true;
  const el = target as Element | null;
  return Boolean(el?.closest?.("[data-zoom-root], [data-pager-ignore]"));
}

export function usePager(getPoints: () => number[], reduce: boolean) {
  const anim = useRef<AnimationPlaybackControls | null>(null);
  const target = useRef<number | null>(null);

  const nearest = useCallback((y: number, pts: number[]) => {
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(p - y) < Math.abs(pts[best] - y)) best = i;
    });
    return best;
  }, []);

  const glideTo = useCallback(
    (y: number, velocity = 0) => {
      anim.current?.stop();
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const to = clamp(y, 0, max);
      if (reduce) {
        window.scrollTo(0, to);
        return;
      }
      target.current = to;
      anim.current = animate(window.scrollY, to, {
        ...GLIDE,
        velocity,
        onUpdate: (v) => window.scrollTo(0, v),
        onComplete: () => {
          anim.current = null;
          target.current = null;
        },
      });
    },
    [reduce],
  );

  const go = useCallback(
    (dir: 1 | -1) => {
      const pts = getPoints();
      if (!pts.length) return;
      const i = clamp(nearest(target.current ?? window.scrollY, pts) + dir, 0, pts.length - 1);
      glideTo(pts[i]);
    },
    [getPoints, glideTo, nearest],
  );

  useEffect(() => {
    // ---- Doigt ----
    let start: { x: number; y: number; scroll: number; idx: number; moved: boolean } | null = null;
    let samples: { t: number; y: number }[] = [];

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || blocked(e.target)) {
        start = null;
        return;
      }
      anim.current?.stop();
      anim.current = null;
      target.current = null;
      const pts = getPoints();
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, scroll: window.scrollY, idx: nearest(window.scrollY, pts), moved: false };
      samples = [{ t: performance.now(), y: window.scrollY }];
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!start.moved) {
        if (Math.abs(dy) < 4 && Math.abs(dx) < 4) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          start = null;
          return;
        }
        start.moved = true;
      }
      e.preventDefault();
      window.scrollTo(0, start.scroll - dy);
      const t = performance.now();
      samples.push({ t, y: window.scrollY });
      while (samples.length > 2 && t - samples[0].t > 100) samples.shift();
    };
    const onTouchEnd = () => {
      const s = start;
      start = null;
      if (!s?.moved) return;
      const now = performance.now();
      const recent = samples.filter((p) => now - p.t <= 100);
      const v =
        recent.length > 1
          ? ((recent[recent.length - 1].y - recent[0].y) / Math.max(16, recent[recent.length - 1].t - recent[0].t)) * 1000
          : 0;
      const travel = window.scrollY - s.scroll;
      const pts = getPoints();
      let i = s.idx;
      if (travel > 40 || v > 350) i = s.idx + 1;
      else if (travel < -40 || v < -350) i = s.idx - 1;
      i = clamp(i, 0, pts.length - 1);
      glideTo(pts[i], clamp(v, -3000, 3000));
    };

    // ---- Molette / trackpad ----
    let lastWheel = 0;
    let locked = false;
    const onWheel = (e: WheelEvent) => {
      if (blocked(e.target) || e.ctrlKey) return;
      e.preventDefault();
      const now = performance.now();
      const quiet = now - lastWheel;
      lastWheel = now;
      if (Math.abs(e.deltaY) < 3) return;
      if (anim.current || (locked && quiet < 180)) return; // inertie du trackpad : ignorée
      locked = true;
      go(e.deltaY > 0 ? 1 : -1);
    };

    // ---- Clavier ----
    const onKey = (e: KeyboardEvent) => {
      if (blocked(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && tag !== "BUTTON" && !e.shiftKey)) {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && tag !== "BUTTON" && e.shiftKey)) {
        e.preventDefault();
        go(-1);
      }
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd);
    document.addEventListener("touchcancel", onTouchEnd);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      anim.current?.stop();
    };
  }, [getPoints, glideTo, go, nearest]);

  return { glideTo, go, stop: () => anim.current?.stop() };
}
