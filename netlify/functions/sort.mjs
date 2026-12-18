// SortSnap proxy - Netlify Functions port of worker/src/index.js (Cloudflare).
// POST /api/sort { system, user } -> streams Thesys chat completion (OpenUI Lang).
// The Thesys key lives in the THESYS_API_KEY environment variable.
const ALLOWED_ORIGINS = [
  "https://alina-dev626.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];
const MODEL = "google/gemini-3.6-flash-free";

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
  const key = process.env.THESYS_API_KEY;
  if (!key) return Response.json({ error: "THESYS_API_KEY not set" }, { status: 500, headers });
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "bad json" }, { status: 400, headers }); }
  const system = String(body.system || "").slice(0, 20000);
  const user = String(body.user || "").slice(0, 2000);
  if (!system || !user) return Response.json({ error: "system and user required" }, { status: 400, headers });
  const upstream = await fetch("https://api.thesys.dev/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({
      model: MODEL,
      stream: true,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => "");
    return Response.json({ error: "thesys " + upstream.status, detail: text.slice(0, 500) }, { status: 502, headers });
  }
  return new Response(upstream.body, {
    status: 200,
    headers: { ...headers, "Content-Type": "text/event-stream", "Cache-Control": "no-store" },
  });
};

export const config = { path: "/api/sort" };
