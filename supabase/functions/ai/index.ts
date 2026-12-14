// Función "ai": intermediaria entre la app y el proveedor de IA.
// - La clave del proveedor queda en el servidor (nunca en el teléfono).
// - Solo responde a usuarios con sesión iniciada.
// - Aplica un límite diario de consultas por persona para no generar costos.
//
// Secretos (Supabase → Edge Functions → Secrets):
//   AI_PROVIDER     "gemini" (predeterminado) u "openai" (cualquier API compatible con OpenAI: Groq, OpenRouter, Ollama…)
//   AI_API_KEY      clave del proveedor
//   AI_MODEL        opcional. Gemini: "gemini-flash-latest" por defecto
//   AI_MODEL_FAST   opcional, modelo para tareas simples (autocompletar fichas)
//   AI_BASE_URL     solo para "openai", ej. https://api.groq.com/openai/v1
//   AI_DAILY_LIMIT  opcional, consultas por persona por día (60 por defecto)
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Img = { mime: string; data: string };
const env = (k: string) => Deno.env.get(k) ?? "";

export async function callGemini(prompt: string, images: Img[], model: string, key: string, fetcher = fetch) {
  const r = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [...images.map((i) => ({ inline_data: { mime_type: i.mime, data: i.data } })), { text: prompt }] }],
      generationConfig: { temperature: 0.6, responseMimeType: "application/json" },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j?.error?.message || `Gemini respondió ${r.status}`), { status: r.status });
  return (j?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
}

export async function callOpenAI(prompt: string, images: Img[], model: string, key: string, base: string, fetcher = fetch) {
  const content = images.length
    ? [{ type: "text", text: prompt }, ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.data}` } }))]
    : prompt;
  const r = await fetcher(`${base.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, temperature: 0.6, messages: [{ role: "user", content }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j?.error?.message || `El proveedor respondió ${r.status}`), { status: r.status });
  return String(j?.choices?.[0]?.message?.content ?? "");
}

if (import.meta.main) Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  // 1) quién llama
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY") || env("SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
  const { data: u } = await admin.auth.getUser(token);
  const user = u?.user;
  if (!user) return json({ error: "Tenés que iniciar sesión" }, 401);

  // 2) pedido
  let body: { prompt?: string; images?: Img[]; tier?: string };
  try { body = await req.json(); } catch { return json({ error: "Pedido inválido" }, 400); }
  const prompt = String(body.prompt ?? "");
  const images = (Array.isArray(body.images) ? body.images : []).slice(0, 2)
    .filter((i) => i && /^image\/(jpeg|png|webp)$/.test(i.mime) && typeof i.data === "string");
  if (!prompt || prompt.length > 60000) return json({ error: "Pedido demasiado largo o vacío" }, 400);
  if (images.some((i) => i.data.length > 2_000_000)) return json({ error: "Imagen demasiado grande" }, 413);

  // 3) límite diario por persona
  const limit = Number(env("AI_DAILY_LIMIT") || 60);
  const day = new Date().toISOString().slice(0, 10);
  const { data: row } = await admin.from("ai_usage").select("n").eq("user_id", user.id).eq("day", day).maybeSingle();
  const n = row?.n ?? 0;
  if (n >= limit) return json({ error: `Llegaste al límite de ${limit} consultas de IA por hoy. Mañana se renueva.` }, 429);
  await admin.from("ai_usage").upsert({ user_id: user.id, day, n: n + 1 });

  // 4) proveedor
  const provider = (env("AI_PROVIDER") || "gemini").toLowerCase();
  const key = env("AI_API_KEY");
  if (!key) return json({ error: "La IA no está configurada en el servidor (falta AI_API_KEY)" }, 503);
  const fast = body.tier === "quick" && env("AI_MODEL_FAST");
  try {
    const text = provider === "openai"
      ? await callOpenAI(prompt, images, fast || env("AI_MODEL") || "gpt-4o-mini", key, env("AI_BASE_URL") || "https://api.openai.com/v1")
      : await callGemini(prompt, images, fast || env("AI_MODEL") || "gemini-flash-latest", key);
    return json({ text });
  } catch (e) {
    const st = (e as { status?: number }).status;
    return json({ error: st === 429 ? "El servicio de IA está saturado o llegó a su límite gratuito. Probá más tarde." : (e as Error).message }, st === 429 ? 429 : 502);
  }
});
