import { NextResponse } from "next/server";
import { getSession } from "@/lib/server/session";
import { getHistoryBody } from "@/lib/server/history";
import { mentionResolver } from "@/lib/server/history-resolver";
import { demoEnabled } from "@/lib/server/demo";
import { demoBody } from "@/lib/server/history-demo";

/** Contenu (blocs) d'un événement de l'Historique, mentions résolues. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new NextResponse("Non autorisé", { status: 401 });
  const { id } = await ctx.params;

  if (demoEnabled()) {
    const blocks = demoBody(id);
    return blocks ? NextResponse.json({ blocks }) : new NextResponse("Introuvable", { status: 404 });
  }

  try {
    const body = await getHistoryBody(id, await mentionResolver());
    if (!body) return new NextResponse("Introuvable", { status: 404 });
    return NextResponse.json(
      { blocks: body.blocks, version: body.item.version },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("[historique]", err);
    return new NextResponse("Notion indisponible", { status: 502 });
  }
}
