import { json } from "@/lib/server/api";

export const dynamic = "force-dynamic";
/** Indica al client quali servizi opzionali sono configurati (senza esporre alcuna chiave). */
export async function GET() {
  return json({
    ai: Boolean(process.env.ANTHROPIC_API_KEY),
    supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  });
}
