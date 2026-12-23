import { redirect } from "next/navigation";
import { CalendarClock } from "lucide-react";
import { Timeline } from "@/components/history/timeline";
import { PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/server/session";
import { isNotionConfigured, listDocuments, type DocumentItem } from "@/lib/server/notion";
import { listHistory } from "@/lib/server/history";
import type { HistoryItem } from "@/lib/history-types";
import { DEMO_DOCS, demoEnabled } from "@/lib/server/demo";
import { DEMO_HISTORY } from "@/lib/server/history-demo";

export const metadata = { title: "Historique · SCI Pialgo" };

export default async function HistoryPage() {
  if (!(await getSession())) redirect("/login");

  let items: HistoryItem[] = [];
  let documents: DocumentItem[] = [];
  let error: string | null = null;
  if (demoEnabled()) {
    items = DEMO_HISTORY;
    documents = DEMO_DOCS;
  } else if (!isNotionConfigured()) {
    error = "La connexion à Notion n'est pas configurée (NOTION_TOKEN).";
  } else {
    const [h, d] = await Promise.allSettled([listHistory(), listDocuments()]);
    if (h.status === "fulfilled") items = h.value;
    else {
      console.error("[historique]", h.reason);
      error = "L'historique est indisponible. Vérifiez que l'intégration Notion a accès à la base « Historique ».";
    }
    if (d.status === "fulfilled") documents = d.value;
  }

  if (error || items.length === 0) {
    return (
      <>
        <PageHeader title="Historique" subtitle="Les moments clés de la SCI, expliqués simplement." />
        <div className="mt-10 flex flex-col items-center rounded-[28px] border border-dashed border-line bg-white/60 px-6 py-16 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-cloud text-mute">
            <CalendarClock className="size-6" strokeWidth={1.6} />
          </span>
          <p className="mt-4 text-[16px] font-medium text-ink">{error ? "Historique indisponible" : "Aucun événement pour l'instant"}</p>
          <p className="mt-1 max-w-sm text-[14px] text-mute">{error ?? "Les événements ajoutés dans Notion apparaîtront ici."}</p>
        </div>
      </>
    );
  }

  return <Timeline items={items} documents={documents} />;
}
