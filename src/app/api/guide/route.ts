import { NextResponse } from "next/server";
import { handle, json, rateLimit } from "@/lib/server/api";
import { aiConfigured, generateGuide } from "@/lib/server/ai";
import { guideBody } from "@/lib/schemas";

export const maxDuration = 60;

export const POST = handle(async (req: Request) => {
  if (!aiConfigured()) return NextResponse.json({ error: "AI non configurata (ANTHROPIC_API_KEY).", code: "ai_not_configured" }, { status: 501 });
  if (!rateLimit(req, "guide", 15)) return NextResponse.json({ error: "Troppe richieste, attendi un minuto.", code: "rate_limited" }, { status: 429 });
  return json(await generateGuide(guideBody.parse(await req.json())));
});
