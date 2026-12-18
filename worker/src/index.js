// SortSnap proxy: keeps THESYS_API_KEY server-side, streams real LLM
// OpenUI Lang back to the browser. System prompt comes from the frontend's
// library.prompt() so the component library stays the single source of truth.
const ALLOWED_ORIGINS = [
  'https://alina-dev626.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]

function cors(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || ''
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(origin) })
    const url = new URL(request.url)
    if (url.pathname !== '/api/sort' || request.method !== 'POST') {
      return new Response('Not found', { status: 404, headers: cors(origin) })
    }
    if (!env.THESYS_API_KEY) {
      return Response.json({ error: 'THESYS_API_KEY secret not set on worker' }, { status: 503, headers: cors(origin) })
    }
    let body
    try { body = await request.json() } catch { return Response.json({ error: 'bad json' }, { status: 400, headers: cors(origin) }) }
    const item = String(body.item || '').trim().slice(0, 120)
    const systemPrompt = String(body.systemPrompt || '').slice(0, 20000)
    if (!item || !systemPrompt.includes('Verdict')) {
      return Response.json({ error: 'item and library systemPrompt required' }, { status: 400, headers: cors(origin) })
    }
    const upstream = await fetch('https://api.thesys.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.THESYS_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.THESYS_MODEL || 'google/gemini-3.6-flash-free',
        stream: true,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Which bin does this go in, and how do I prepare it? Item: ${item}` },
        ],
      }),
    })
    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => '')
      return Response.json({ error: `upstream ${upstream.status}`, detail: detail.slice(0, 300) },
        { status: 502, headers: cors(origin) })
    }
    return new Response(upstream.body, {
      headers: { ...cors(origin), 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
    })
  },
}
