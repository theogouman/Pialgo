"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Copy, CopyCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { copyText } from "@/lib/clipboard";
import { sectionsAsText, type IdentityField, type IdentitySection } from "@/lib/sci";
import { cn } from "@/lib/utils";

const ICON_SWAP = {
  initial: { opacity: 0, scale: 0.6, filter: "blur(4px)" },
  animate: { opacity: 1, scale: 1, filter: "blur(0px)" },
  exit: { opacity: 0, scale: 0.6, filter: "blur(4px)" },
  transition: { type: "spring", visualDuration: 0.25, bounce: 0.2 },
} as const;

export function IdentityView({ sections }: { sections: IdentitySection[] }) {
  const reduce = useReducedMotion();
  const [copied, setCopied] = useState<string | null>(null);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy(id: string, text: string, label: string) {
    const ok = await copyText(text);
    setCopied(ok ? id : null);
    setToast({ key: Date.now(), text: ok ? `${label} copié` : "Copie impossible" });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setCopied(null);
      setToast(null);
    }, 1800);
  }

  const allCopied = copied === "__all";

  return (
    <>
      <PageHeader
        title="Identité"
        subtitle="Les informations légales et bancaires de la SCI. Touchez une ligne pour la copier."
        actions={
          <button
            type="button"
            onClick={() => copy("__all", sectionsAsText(sections), "Tout")}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-[14px] font-medium text-ink shadow-[0_1px_2px_rgba(20,20,20,0.05)] transition-transform active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mute/50"
          >
            <span className="relative grid size-4 place-items-center">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span key={allCopied ? "ok" : "copy"} {...(reduce ? {} : ICON_SWAP)} className="grid place-items-center">
                  {allCopied ? <CopyCheck className="size-4" strokeWidth={2} /> : <Copy className="size-4" strokeWidth={2} />}
                </motion.span>
              </AnimatePresence>
            </span>
            Tout copier
          </button>
        }
      />

      <div className="mt-10 space-y-8 sm:mt-14">
        {sections.map((section, si) => (
          <Section key={section.id} section={section} index={si} copied={copied} onCopy={copy} reduce={!!reduce} />
        ))}
        <p className="px-2 text-[12px] text-mute">
          Sources : extrait Kbis du 05/11/2026, synthèse INPI (formalité J00296704927) et RIB LCL du 16/11/2026.
        </p>
      </div>

      {/* Confirmation */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40 grid place-items-center">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.key}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98, filter: "blur(4px)" }}
              transition={{ type: "spring", visualDuration: 0.3, bounce: 0.15 }}
              // Même cellule de grille : le toast sortant et l'entrant se superposent.
              className="col-start-1 row-start-1 inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-ink px-4 py-2.5 text-[14px] font-medium text-white shadow-[0_10px_30px_-10px_rgba(20,20,20,0.5)]"
            >
              <Check className="size-4" strokeWidth={2.4} />
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

function Section({
  section,
  index,
  copied,
  onCopy,
  reduce,
}: {
  section: IdentitySection;
  index: number;
  copied: string | null;
  onCopy: (id: string, text: string, label: string) => void;
  reduce: boolean;
}) {
  const key = `__section:${section.id}`;
  const done = copied === key;
  return (
    <motion.section
      aria-labelledby={`section-${section.id}`}
      initial={reduce ? false : { opacity: 0, y: 10, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ type: "spring", visualDuration: 0.5, bounce: 0.1, delay: 0.06 + index * 0.05 }}
    >
      <div className="mb-2.5 flex items-center justify-between px-2">
        <h2 id={`section-${section.id}`} className="text-[13px] font-medium uppercase tracking-[0.08em] text-mute">
          {section.title}
        </h2>
        {section.copyLabel && section.fields.length > 0 && (
          <button
            type="button"
            onClick={() => onCopy(key, sectionsAsText([section]), section.title)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-ink-soft transition-colors hover:bg-cloud focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mute/50"
          >
            <span className="relative grid size-3.5 place-items-center">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span key={done ? "ok" : "copy"} {...(reduce ? {} : ICON_SWAP)} className="grid place-items-center">
                  {done ? <Check className="size-3.5" strokeWidth={2.4} /> : <Copy className="size-3.5" strokeWidth={2} />}
                </motion.span>
              </AnimatePresence>
            </span>
            {section.copyLabel}
          </button>
        )}
      </div>
      {section.fields.length ? (
        <ul className="overflow-hidden rounded-[24px] border border-line bg-white shadow-[0_1px_2px_rgba(20,20,20,0.05),0_12px_32px_-18px_rgba(20,20,20,0.18)]">
          {section.fields.map((field) => (
            <Row key={field.id} field={field} copied={copied === `${section.id}:${field.id}`} onCopy={(_, t, l) => onCopy(`${section.id}:${field.id}`, t, l)} />
          ))}
        </ul>
      ) : (
        <p className="rounded-[24px] border border-dashed border-line bg-white/60 px-5 py-6 text-center text-[14px] text-mute">
          {section.empty ?? "Non renseigné."}
        </p>
      )}
    </motion.section>
  );
}

function Row({
  field,
  copied,
  onCopy,
}: {
  field: IdentityField;
  copied: boolean;
  onCopy: (id: string, text: string, label: string) => void;
}) {
  const reduce = useReducedMotion();
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        onClick={() => onCopy(field.id, field.copy, field.label)}
        aria-label={`Copier ${field.label} : ${field.copy}`}
        className={cn(
          "group flex w-full items-center gap-4 px-5 py-4 text-left outline-none transition-colors duration-200 focus-visible:bg-cloud sm:px-6",
          copied ? "bg-cloud" : "hover:bg-canvas active:bg-cloud",
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-mute">{field.label}</span>
          <span
            className={cn(
              "mt-0.5 block text-ink",
              field.long
                ? "text-[15px] leading-relaxed"
                : "break-words text-[17px] font-medium tabular-nums tracking-[-0.01em]",
            )}
          >
            {field.value}
          </span>
          {field.hint && <span className="mt-0.5 block text-[13px] text-ink-soft">{field.hint}</span>}
        </span>
        <span
          className={cn(
            "relative grid size-9 shrink-0 place-items-center rounded-full transition-colors duration-200",
            copied ? "bg-ink text-white" : "bg-cloud text-ink-soft group-hover:bg-line",
          )}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={copied ? "ok" : "copy"} {...(reduce ? {} : ICON_SWAP)} className="grid place-items-center">
              {copied ? <Check className="size-[17px]" strokeWidth={2.4} /> : <Copy className="size-[16px]" strokeWidth={2} />}
            </motion.span>
          </AnimatePresence>
        </span>
      </button>
    </li>
  );
}
