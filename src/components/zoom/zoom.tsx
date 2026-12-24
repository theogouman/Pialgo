"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { motion, useTransform, type MotionValue } from "motion/react";
import { cn } from "@/lib/utils";
import { ZoomEngine, ZOOM_REST_SHADOW, type ObjectMeta } from "./engine";

export { ZOOM_REST_SHADOW };

export type ZoomContextValue = {
  engine: ZoomEngine;
  activeId: string | null;
  open: (id: string) => void;
  close: () => void;
  /** Fermeture rapide en fondu (quitter plusieurs niveaux d'un coup). */
  dismiss: () => void;
};

const ZoomContext = createContext<ZoomContextValue | null>(null);

export function useZoom() {
  const ctx = useContext(ZoomContext);
  if (!ctx) throw new Error("useZoom doit être utilisé dans <ZoomProvider>");
  return ctx;
}

/** Fournit un moteur de transition. Une paire source/destination = un id. */
export function ZoomProvider({ children }: { children: ReactNode }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [engine] = useState(() => new ZoomEngine((id) => setActiveId(id)));
  useEffect(() => {
    engine.attach();
    return () => engine.detach();
  }, [engine]);

  const open = useCallback((id: string) => engine.open(id), [engine]);
  const close = useCallback(() => engine.close(), [engine]);
  const dismiss = useCallback(() => engine.dismiss(), [engine]);
  const value = useMemo(() => ({ engine, activeId, open, close, dismiss }), [engine, activeId, open, close, dismiss]);
  return <ZoomContext value={value}>{children}</ZoomContext>;
}

/**
 * Élément source (miniature). Son rayon de coin est lu dans le CSS calculé.
 * Il reçoit l'ombre « posée » commune à l'objet, pour une continuité parfaite.
 */
export function ZoomSource({
  id,
  className,
  style,
  children,
}: {
  id: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const { engine } = useZoom();
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      engine.register(id, el);
      return () => engine.register(id, null);
    },
    [engine, id],
  );
  return (
    <div ref={ref} data-zoom-source={id} className={cn("overflow-hidden", className)} style={{ boxShadow: ZOOM_REST_SHADOW, ...style }}>
      {children}
    </div>
  );
}

/** Emplacement de destination dans la vue détail. L'objet vient s'y poser. */
export function ZoomTarget({
  className,
  style,
  children,
  zoom,
}: {
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  /** Niveau de zoom visé, si plusieurs sont imbriqués (sinon le plus proche). */
  zoom?: ZoomContextValue;
}) {
  const ctx = useContext(ZoomContext);
  const engine = (zoom ?? ctx)!.engine;
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      engine.setEl("slot", el);
    },
    [engine],
  );
  return (
    <div ref={ref} data-zoom-target className={cn("relative", className)} style={style}>
      {children}
    </div>
  );
}

/** Éléments secondaires de la destination : fondu + léger décalage, après l'objet. */
export function ZoomSecondary({
  className,
  children,
  offset = 10,
  zoom,
}: {
  className?: string;
  children: ReactNode;
  offset?: number;
  /** Niveau de zoom visé, si plusieurs sont imbriqués (sinon le plus proche). */
  zoom?: ZoomContextValue;
}) {
  const ctx = useContext(ZoomContext);
  const engine = (zoom ?? ctx)!.engine;
  const chrome = engine.chrome as MotionValue<number>;
  // Au repos, aucune transformation (pas de calque composité inutile autour de contenus
  // potentiellement immenses, ex. pages d'un document zoomé).
  const transform = useTransform(chrome, (v) => (v >= 0.999 ? "none" : `translateY(${(1 - v) * offset}px)`));
  return (
    <motion.div className={className} style={{ opacity: chrome, transform }}>
      {children}
    </motion.div>
  );
}

type PresentationProps = {
  /** Contenu de l'objet qui zoome (image, couverture…), rendu en « cover ». */
  renderObject: (id: string) => ReactNode;
  /**
   * Décor optionnel affiché par-dessus l'objet, à l'identique de la source (titre, voile…).
   * Il n'est pas mis à l'échelle et s'estompe pendant l'ouverture. Marquer chaque calque
   * avec data-zoom-fade.
   */
  renderOverlay?: (id: string) => ReactNode;
  /** Ratio naturel du contenu de l'objet et son alignement (équivalent object-position). */
  getMeta: (id: string) => ObjectMeta;
  /** Contenu de la vue détail ; doit contenir un <ZoomTarget/>. */
  children: (id: string) => ReactNode;
  labelledBy?: string;
  panelClassName?: string;
  surfaceClassName?: string;
  contentClassName?: string;
  backdropClassName?: string;
  /** false : le pincement zoome la page (lecture) au lieu de fermer. Défaut : true. */
  pinchToClose?: boolean;
  /**
   * L'objet passe DERRIÈRE le contenu de la vue détail : il devient la surface de la
   * fiche (carte → fiche). Par défaut il est devant (miniature → aperçu).
   */
  objectBehind?: boolean;
  /** Classes de l'objet (fond…). */
  objectClassName?: string;
  /** Taille du calque décor : cadre animé (défaut) ou taille de la source. */
  overlayFit?: "frame" | "source";
  /** Geste de fermeture : carte détachée (défaut) ou feuille iOS (bottom sheet). */
  dragStyle?: "card" | "sheet";
  /** Au repos, la destination affiche son propre contenu (voir engine.handoff). */
  handoff?: boolean;
  /** Masque la page dessous une fois ouvert (niveau opaque : mémoire graphique libérée). */
  hideBehind?: boolean;
  /** Ouverture en feuille qui monte du bas (la fermeture reste un zoom vers la source). */
  openStyle?: "zoom" | "sheet";
  /** Couleur appliquée à la page et à la barre du navigateur pendant l'ouverture (évaluée à l'ouverture). */
  pageColor?: string | (() => string | null);
};

/** Vue détail plein écran, portée dans <body>. */
export function ZoomPresentation({
  renderObject,
  renderOverlay,
  getMeta,
  children,
  labelledBy,
  panelClassName,
  surfaceClassName,
  contentClassName,
  backdropClassName,
  pinchToClose = true,
  pageColor,
  objectBehind = false,
  objectClassName,
  overlayFit = "frame",
  dragStyle = "card",
  handoff = false,
  openStyle = "zoom",
  hideBehind = false,
}: PresentationProps) {
  const { engine, activeId, close } = useZoom();
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const meta = activeId ? getMeta(activeId) : null;

  useLayoutEffect(() => {
    engine.setOptions({ pinchToClose, pageColor: pageColor ?? null, overlayFit, contentFollowsGesture: objectBehind, dragStyle, handoff, openStyle, hideBehind });
  }, [engine, pinchToClose, pageColor, overlayFit, objectBehind, dragStyle, handoff, openStyle, hideBehind]);

  // Le contenu de l'objet peut changer de ratio (miniature chargée…).
  useLayoutEffect(() => {
    if (!meta) return;
    engine.setMeta(meta);
  }, [engine, meta?.aspect, meta?.align?.[0], meta?.align?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  // Montage : positionne l'objet sur la source AVANT la première peinture.
  useLayoutEffect(() => {
    if (!activeId) return;
    engine.mounted();
  }, [engine, activeId]);

  useEffect(() => {
    if (!activeId) return;
    const scroller = scrollerRef.current;
    engine.setEl("scroller", scroller);
    const unbind = scroller ? engine.bindGestures(scroller) : undefined;
    const onResize = () => engine.schedule();
    const onKey = (e: KeyboardEvent) => {
      if (!engine.isTopmost()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "Tab") {
        trapFocus(e, engine.els.dialog);
      }
    };
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    document.addEventListener("keydown", onKey);
    return () => {
      unbind?.();
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      document.removeEventListener("keydown", onKey);
    };
  }, [engine, activeId, close]);

  if (!activeId) return null;

  const set = (key: keyof ZoomEngine["els"]) => (el: HTMLElement | null) => engine.setEl(key, el);

  const onBackdropClick = (e: React.MouseEvent) => {
    if (engine.clickSuppressed()) return;
    if (e.target === e.currentTarget) close();
  };

  return createPortal(
    // Hauteur « grand viewport » (lvh) : le calque passe aussi sous les barres
    // flottantes de Safari, sans bandeau de couleur de page en dessous.
    <div ref={set("root")} className="fixed inset-x-0 top-0 z-50 h-[100lvh]" data-zoom-root>
      <div
        ref={set("backdrop")}
        aria-hidden
        className={cn("absolute inset-0 bg-[#0b0b14]/40", backdropClassName)}
        style={{ opacity: 0 }}
      />
      <div
        ref={scrollerRef}
        className="absolute inset-0 overflow-y-auto overscroll-none"
        style={{ touchAction: pinchToClose ? "pan-y" : "manipulation" }}
        onClick={onBackdropClick}
      >
        <div ref={set("content")} className={cn("relative min-h-full", contentClassName)} onClick={onBackdropClick}>
          <div
            ref={set("dialog")}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            tabIndex={-1}
            className={cn("relative outline-none", objectBehind && "z-10", panelClassName)}
          >
            <div ref={set("surface")} aria-hidden className={cn("absolute inset-0", surfaceClassName)} style={{ opacity: 0 }} />
            <div className="relative">{children(activeId)}</div>
          </div>
          {/* L'objet : un seul élément, au-dessus de tout, jamais dupliqué. */}
          <div
            ref={set("object")}
            data-zoom-object
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-0 top-0 overflow-hidden",
              objectBehind ? "z-0" : "z-10",
              objectClassName ?? "bg-[#F4F4F9]",
            )}
            style={{
              contain: "strict",
              willChange: "transform",
              transformOrigin: "0 0",
              // Force WebKit à découper les calques composités selon l'arrondi.
              WebkitMaskImage: "-webkit-radial-gradient(white, black)",
            }}
          >
            <div ref={set("inner")} data-zoom-inner className="absolute left-0 top-0" style={{ transformOrigin: "0 0", willChange: "transform" }}>
              {renderObject(activeId)}
            </div>
            {renderOverlay && (
              <div ref={set("overlay")} className="absolute inset-0">
                {renderOverlay(activeId)}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function trapFocus(e: KeyboardEvent, container?: HTMLElement | null) {
  if (!container) return;
  const focusables = Array.from(
    container.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'),
  ).filter((el) => el.offsetParent !== null);
  if (!focusables.length) {
    e.preventDefault();
    container.focus();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || active === container)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && active === last) {
    e.preventDefault();
    first.focus();
  }
}
