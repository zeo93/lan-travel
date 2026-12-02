import { NextResponse } from "next/server";
import { handle, json, rateLimit } from "@/lib/server/api";
import { aiConfigured, runChat } from "@/lib/server/ai";
import { chatBody } from "@/lib/schemas";

export const maxDuration = 60;

export const POST = handle(async (req: Request) => {
  if (!aiConfigured()) {
    return NextResponse.json({ error: "Assistente AI non configurato: imposta ANTHROPIC_API_KEY sul server.", code: "ai_not_configured" }, { status: 501 });
  }
  if (!rateLimit(req, "chat", 20)) return NextResponse.json({ error: "Troppe richieste, attendi un minuto.", code: "rate_limited" }, { status: 429 });
  const body = chatBody.parse(await req.json());
  return json(await runChat(body.messages, body.context));
});
