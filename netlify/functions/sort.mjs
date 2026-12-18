// SortSnap proxy - Netlify Functions port of worker/src/index.js (Cloudflare).
// POST /api/sort { item, systemPrompt } -> streams Thesys chat completion (OpenUI Lang).
// The Thesys key lives in the THESYS_API_KEY environment variable.
const ALLOWED_ORIGINS = [
  "https://alina-dev626.github.io",
  "https://sortsnap-proxy.netlify.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];
const MODEL = "gemini-flash-lite-latest";

function cors(origin) {
  const ok = ALLOWED_ORIGINS.includes(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

export default async (request) => {
  const origin = request.headers.get("Origin") || "";
  const headers = cors(origin);
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (url.pathname !== "/api/sort" || request.method !== "POST") {
    return Response.json({ error: "POST /api/sort only" }, { status: 404, headers });
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: "THESYS_API_KEY not set" }, { status: 500, headers });
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "bad json" }, { status: 400, headers }); }
  const item = String(body.item || "").slice(0, 200);
  const systemPrompt = String(body.systemPrompt || "").slice(0, 20000);
  if (!item || !systemPrompt.includes("Verdict")) {
    return Response.json({ error: "item and systemPrompt required" }, { status: 400, headers });
  }
  const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({
      model: MODEL,
      stream: true,
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: item },
      ],
    }),
  });
  console.log("thesys upstream status", upstream.status, "key length", key.length);
  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => "");
    console.log("thesys upstream error", text.slice(0, 500));
    return Response.json({ error: "thesys " + upstream.status, detail: text.slice(0, 500) }, { status: 502, headers });
  }
  return new Response(upstream.body, {
    status: 200,
    headers: { ...headers, "Content-Type": "text/event-stream", "Cache-Control": "no-store" },
  });
};

export const config = { path: "/api/sort" };
