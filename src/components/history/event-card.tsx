import { ArrowUpRight } from "lucide-react";
import type { HistoryItem } from "@/lib/history-types";
import { STATE_INFO, shortDate, themeColor, wash } from "./theme-ui";

export function ThemeTag({ item, className = "" }: { item: HistoryItem; className?: string }) {
  if (!item.theme) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${className}`} style={{ color: themeColor(item.theme) }}>
      <span className="size-1.5 rounded-full" style={{ background: themeColor(item.theme) }} />
      {item.theme}
    </span>
  );
}

export function StateTag({ item, withHint = false }: { item: HistoryItem; withHint?: boolean }) {
  const info = item.state ? STATE_INFO[item.state] : null;
  if (!info) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium" style={{ color: info.color, background: `color-mix(in srgb, ${info.color} 10%, white)` }}>
      <span className="size-1.5 rounded-full" style={{ background: info.color }} />
      {info.label}
      {withHint && <span className="font-normal opacity-80">· {info.hint}</span>}
    </span>
  );
}

/**
 * Face de la carte : affichée dans la frise ET comme calque décor de l'objet zoomé
 * (même mise en page à la taille de la source : continuité parfaite).
 */
export function EventCardFace({ item, fade = false }: { item: HistoryItem; fade?: boolean }) {
  return (
    <div
      {...(fade ? { "data-zoom-fade": "" } : {})}
      className="flex h-full flex-col px-5 pb-3.5 pt-4 sm:px-6"
      style={{ background: wash(item.theme) }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium tabular-nums text-ink-soft">{shortDate(item.date)}</span>
        <ThemeTag item={item} />
      </div>
      <h3 className="mt-2.5 line-clamp-2 text-[19px] font-semibold leading-snug tracking-[-0.015em] text-ink">{item.title}</h3>
      {item.summary && <p className="mt-1.5 line-clamp-3 text-[15px] leading-relaxed text-ink-soft">{item.summary}</p>}
      <div className="mt-auto flex items-center justify-between pt-4">
        <span>{item.state && item.state !== "Documenté" ? <StateTag item={item} /> : null}</span>
        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-mute">
          Lire
          <ArrowUpRight className="size-3.5" strokeWidth={2} />
        </span>
      </div>
    </div>
  );
}
