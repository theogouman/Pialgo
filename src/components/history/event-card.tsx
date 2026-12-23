import type { HistoryItem } from "@/lib/history-types";
import { STATE_INFO, shortDate, themeColor, wash } from "./theme-ui";

/** Étiquette de couleur : fond teinté bien visible sur blanc (comme l'état). */
function tagStyle(color: string) {
  return { color, background: `color-mix(in srgb, ${color} 14%, white)` };
}

export function ThemeTag({ item, className = "" }: { item: HistoryItem; className?: string }) {
  if (!item.theme) return null;
  const color = themeColor(item.theme);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium ${className}`}
      style={tagStyle(color)}
    >
      <span className="size-1.5 rounded-full" style={{ background: color }} />
      {item.theme}
    </span>
  );
}

export function StateTag({ item, withHint = false }: { item: HistoryItem; withHint?: boolean }) {
  const info = item.state ? STATE_INFO[item.state] : null;
  if (!info) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium" style={tagStyle(info.color)}>
      <span className="size-1.5 rounded-full" style={{ background: info.color }} />
      {info.label}
      {withHint && <span className="font-normal opacity-80">· {info.hint}</span>}
    </span>
  );
}

/**
 * Face de la carte, compacte : affichée dans la frise ET comme calque décor de l'objet
 * zoomé (même mise en page à la taille de la source : continuité parfaite).
 */
export function EventCardFace({ item, fade = false }: { item: HistoryItem; fade?: boolean }) {
  return (
    <div
      {...(fade ? { "data-zoom-fade": "" } : {})}
      className="flex h-full flex-col px-4 py-3.5 sm:px-5"
      style={{ background: wash(item.theme, 90) }}
    >
      <div className="flex items-center gap-2">
        <span className="min-w-0 truncate whitespace-nowrap text-[13px] font-medium tabular-nums text-ink-soft">
          {shortDate(item.date)}
          {item.state && item.state !== "Documenté" && STATE_INFO[item.state] && (
            <span style={{ color: STATE_INFO[item.state]!.color }}> · {STATE_INFO[item.state]!.label}</span>
          )}
        </span>
        <span className="ml-auto" />
        <ThemeTag item={item} />
      </div>
      <h3 className="mt-2 line-clamp-2 text-[17px] font-semibold leading-snug tracking-[-0.015em] text-ink">{item.title}</h3>
      {item.summary && <p className="mt-1 line-clamp-2 text-[14.5px] leading-snug text-ink-soft">{item.summary}</p>}
    </div>
  );
}
