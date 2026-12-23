"use client";

import { useEffect, type ReactNode } from "react";
import { ArrowRight, Check, FileText } from "lucide-react";
import type { Block, Rich } from "@/lib/history-types";
import type { DocumentItem } from "@/components/documents/types";
import { Cover } from "@/components/documents/cover";
import { prefetchDocument, requestThumb } from "@/components/documents/thumbnails";
import { ZoomSource, useZoom } from "@/components/zoom/zoom";
import { cn } from "@/lib/utils";

export type MentionHandlers = {
  documents: Map<string, DocumentItem>; // clé : id sans tirets
  eventTitle: (id: string) => string | null;
  openEvent: (id: string) => void;
};

/** Mention d'un document : pastille avec miniature, qui s'agrandit en fiche document. */
function DocumentChip({ doc, label }: { doc: DocumentItem; label: string }) {
  const { open } = useZoom();
  useEffect(() => requestThumb(doc), [doc]);
  return (
    <button
      type="button"
      onPointerDown={() => prefetchDocument(doc)}
      onClick={() => {
        prefetchDocument(doc);
        open(doc.id);
      }}
      className="mx-0.5 inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-white py-[3px] pl-[3px] pr-3 align-middle text-[14px] font-medium leading-tight text-ink shadow-[0_1px_2px_rgba(20,20,20,0.05)] transition-[background-color,transform] duration-200 hover:bg-cloud active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mute/50"
      aria-label={`Ouvrir le document ${doc.title}`}
    >
      <ZoomSource id={doc.id} className="h-7 w-[22px] shrink-0 rounded-[6px] bg-cloud">
        <Cover doc={doc} />
      </ZoomSource>
      <span className="truncate">{label}</span>
    </button>
  );
}

function Inline({ r, m }: { r: Rich; m: MentionHandlers }) {
  if (r.mention?.kind === "document") {
    const doc = m.documents.get(r.mention.id);
    if (doc) return <DocumentChip doc={doc} label={r.text.trim() || doc.title} />;
  }
  if (r.mention?.kind === "event" && m.eventTitle(r.mention.id)) {
    const id = r.mention.id;
    return (
      <button
        type="button"
        onClick={() => m.openEvent(id)}
        className="inline-flex items-center gap-1 rounded font-medium text-ink underline decoration-line decoration-2 underline-offset-4 transition-colors hover:decoration-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mute/50"
      >
        {r.text}
        <ArrowRight className="size-3.5" strokeWidth={2} />
      </button>
    );
  }
  if (r.mention) {
    // Page Notion hors de l'application (ou document introuvable) : texte simple, sans lien externe.
    return (
      <span className="inline-flex items-center gap-1 font-medium text-ink">
        <FileText className="size-3.5 text-mute" strokeWidth={2} />
        {r.text}
      </span>
    );
  }
  let node: ReactNode = r.text;
  if (r.code) node = <code className="rounded bg-cloud px-1 py-0.5 font-mono text-[0.9em]">{node}</code>;
  const cls = cn(r.bold && "font-semibold text-ink", r.italic && "italic", r.underline && "underline", r.strike && "line-through");
  if (r.href)
    return (
      <a href={r.href} target="_blank" rel="noopener" className={cn("underline decoration-line underline-offset-4 hover:decoration-ink", cls)}>
        {node}
      </a>
    );
  return cls ? <span className={cls}>{node}</span> : <>{node}</>;
}

const Text = ({ rich, m }: { rich: Rich[]; m: MentionHandlers }) => (
  <>
    {rich.map((r, i) => (
      <Inline key={i} r={r} m={m} />
    ))}
  </>
);

/** Regroupe les éléments de liste consécutifs. */
function group(blocks: Block[]) {
  const out: (Block | { type: "list"; kind: "ul" | "ol" | "todo"; items: Block[] })[] = [];
  for (const b of blocks) {
    if (b.type === "ul" || b.type === "ol" || b.type === "todo") {
      const last = out[out.length - 1];
      if (last && last.type === "list" && last.kind === b.type) last.items.push(b);
      else out.push({ type: "list", kind: b.type, items: [b] });
    } else out.push(b);
  }
  return out;
}

export function RichContent({ blocks, m, nested = false }: { blocks: Block[]; m: MentionHandlers; nested?: boolean }) {
  return (
    <div className={cn("flex flex-col", nested ? "gap-2 pt-2" : "gap-4")}>
      {group(blocks).map((b, i) => {
        // Texte révélé ligne à ligne (« Texts reveal », transitions.dev).
        const style = { "--i": Math.min(i, 12) } as React.CSSProperties;
        if (b.type === "list") {
          const Tag = b.kind === "ol" ? "ol" : "ul";
          return (
            <Tag key={i} className="t-body-line flex flex-col gap-2" style={style}>
              {b.items.map((it, j) => (
                <li key={j} className="flex gap-3 text-[16px] leading-relaxed text-ink-soft">
                  {b.kind === "todo" && it.type === "todo" ? (
                    <span
                      aria-label={it.checked ? "Fait" : "À faire"}
                      className={cn(
                        "mt-[5px] grid size-[18px] shrink-0 place-items-center rounded-[6px] border",
                        it.checked ? "border-ink bg-ink text-white" : "border-mute/50 bg-white",
                      )}
                    >
                      {it.checked && <Check className="size-3" strokeWidth={3} />}
                    </span>
                  ) : b.kind === "ol" ? (
                    <span className="mt-[1px] w-5 shrink-0 text-right text-[15px] font-medium tabular-nums text-mute">{j + 1}.</span>
                  ) : (
                    <span className="mt-[11px] size-[5px] shrink-0 rounded-full bg-mute" />
                  )}
                  <div className={cn("min-w-0 flex-1", it.type === "todo" && it.checked && "text-mute line-through decoration-mute/40")}>
                    {"rich" in it && <Text rich={it.rich} m={m} />}
                    {"children" in it && it.children?.length ? <RichContent blocks={it.children} m={m} nested /> : null}
                  </div>
                </li>
              ))}
            </Tag>
          );
        }
        switch (b.type) {
          case "divider":
            return <hr key={i} className="t-body-line my-2 border-line" style={style} />;
          case "h1":
          case "h2":
            return (
              <h3 key={i} className="t-body-line mt-4 text-[20px] font-semibold tracking-[-0.015em] text-ink first:mt-0" style={style}>
                <Text rich={b.rich} m={m} />
              </h3>
            );
          case "h3":
            return (
              <h4 key={i} className="t-body-line mt-2 text-[16px] font-semibold text-ink" style={style}>
                <Text rich={b.rich} m={m} />
              </h4>
            );
          case "quote":
            return (
              <blockquote key={i} className="t-body-line border-l-2 border-ink/20 pl-4 text-[16px] italic leading-relaxed text-ink-soft" style={style}>
                <Text rich={b.rich} m={m} />
              </blockquote>
            );
          case "callout":
            return (
              <div key={i} className="t-body-line flex gap-3 rounded-[18px] bg-cloud px-4 py-3.5 text-[15px] leading-relaxed text-ink-soft" style={style}>
                {b.icon && <span aria-hidden>{b.icon}</span>}
                <div className="min-w-0">
                  <Text rich={b.rich} m={m} />
                  {b.children?.length ? <RichContent blocks={b.children} m={m} nested /> : null}
                </div>
              </div>
            );
          case "toggle":
            return (
              <details key={i} className="t-body-line group rounded-[18px] border border-line px-4 py-3" style={style}>
                <summary className="cursor-pointer list-none text-[16px] font-medium text-ink">
                  <Text rich={b.rich} m={m} />
                </summary>
                {b.children?.length ? <RichContent blocks={b.children} m={m} nested /> : null}
              </details>
            );
          default:
            return (
              <p key={i} className="t-body-line text-[16px] leading-relaxed text-ink-soft" style={style}>
                <Text rich={b.rich} m={m} />
                {"children" in b && b.children?.length ? <RichContent blocks={b.children} m={m} nested /> : null}
              </p>
            );
        }
      })}
    </div>
  );
}
