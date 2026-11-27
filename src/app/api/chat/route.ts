import { connection } from "next/server";
import { askAssistant, chatEnabled, type ChatMessage } from "@/lib/chat";

const MAX_CHARS = 800;
const HISTORY = 14;
// Kötüye kullanım ve maliyet sınırı. Bellekte tutulur (tek konteyner); yeniden başlatınca sıfırlanır.
const PER_MINUTE = 8;
const PER_DAY_IP = 100;
const PER_DAY_ALL = 1500;

const hits = new Map<string, { n: number; until: number }>();
function allow(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
  const h = hits.get(key);
  if (!h || h.until < now) {
    hits.set(key, { n: 1, until: now + windowMs });
    return true;
  }
  return ++h.n <= limit;
}

/** Sohbet açık mı? Anahtar build'de değil çalışırken okunur. */
export async function GET() {
  await connection();
  return Response.json({ enabled: chatEnabled() });
}

export async function POST(req: Request) {
  if (!chatEnabled()) return Response.json({ error: "kapali" }, { status: 503 });

  // Başka sitelerden gelen istekler anahtarı harcayamasın
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!origin || URL.parse(origin)?.host !== host) return Response.json({ error: "izin_yok" }, { status: 403 });

  const data = await req.json().catch(() => null);
  const messages: ChatMessage[] = (Array.isArray(data?.messages) ? data.messages : [])
    .filter((m: ChatMessage) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-HISTORY)
    .map((m: ChatMessage) => ({ role: m.role, content: m.content.slice(0, m.role === "user" ? MAX_CHARS : 2000) }));
  if (messages.at(-1)?.role !== "user") return Response.json({ error: "gecersiz" }, { status: 400 });

  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "?";
  if (!allow(`m:${ip}`, PER_MINUTE, 60_000) || !allow(`d:${ip}`, PER_DAY_IP, 86_400_000) || !allow("all", PER_DAY_ALL, 86_400_000))
    return Response.json({ error: "sinir" }, { status: 429 });

  const page = String(data?.page ?? "/").replace(/[^\w\-/]/g, "").slice(0, 200) || "/";
  try {
    return Response.json(await askAssistant(messages, page));
  } catch (e) {
    console.error("[sohbet]", (e as Error).message);
    return Response.json({ error: "yanit_yok" }, { status: 502 });
  }
}
