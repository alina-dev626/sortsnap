import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { defineComponent, createLibrary, Renderer } from '@openuidev/react-lang'
import { z } from 'zod/v4'
import './style.css'

/* ---------- OpenUI component library: the screens the model may emit ---------- */
const BIN = {
  Recyclable: { color: '#2563eb', icon: '♻️', label: 'Recyclable bin' },
  Kitchen: { color: '#16a34a', icon: '🍃', label: 'Kitchen / food waste bin' },
  Hazardous: { color: '#dc2626', icon: '☣️', label: 'Hazardous waste point' },
  Residual: { color: '#374151', icon: '🗑️', label: 'Residual / other waste bin' },
  Special: { color: '#9333ea', icon: '📍', label: 'Special drop-off point' },
}

const Verdict = defineComponent({
  name: 'Verdict',
  description: 'The sorting answer screen: item, bin, confidence, preparation steps and the trap to avoid',
  props: z.object({
    item: z.string().describe('Item name'),
    bin: z.enum(['Recyclable', 'Kitchen', 'Hazardous', 'Residual', 'Special']),
    confidence: z.number().describe('0-100'),
    why: z.string().describe('One-line reason'),
    steps: z.array(z.string()).describe('Preparation steps before binning'),
    trap: z.string().describe('The common mistake people make with this item'),
  }),
  component: ({ props }) => {
    const b = BIN[props.bin] || BIN.Residual
    return (
      <div className="verdict" style={{ borderColor: b.color }}>
        <div className="verdict-head" style={{ background: b.color }}>
          <span className="verdict-icon">{b.icon}</span>
          <div>
            <div className="verdict-item">{props.item}</div>
            <div className="verdict-bin">→ {b.label}</div>
          </div>
          <div className="verdict-conf">{props.confidence}%<small>sure</small></div>
        </div>
        <p className="verdict-why">{props.why}</p>
        <ol className="verdict-steps">
          {props.steps.map((s, i) => <li key={i}><span>{i + 1}</span>{s}</li>)}
        </ol>
        <div className="verdict-trap">⚠️ <b>Don't:</b> {props.trap}</div>
      </div>
    )
  },
})

const library = createLibrary({ components: [Verdict], root: 'Verdict' })

/* ---------- Offline fallback only ----------
   Primary path: a real LLM generates the OpenUI Lang. The frontend sends
   library.prompt() as the system prompt to our Cloudflare Worker proxy,
   which holds the Thesys key server-side and streams the model's Lang
   back. This local rulebook is used ONLY when the live call fails, and
   the UI labels it as an offline fallback. */
const KB = [
  [/banana|apple core|orange peel|fruit|vegetable|coffee grounds|tea leaves|eggshell|香蕉|果皮|咖啡渣|蛋壳/i, 'Kitchen', 98, 'It rots fast and composts well — food waste, not recycling.', ['Drain any liquid', 'Remove stickers and rubber bands', 'Drop it in loose, no plastic bag'], 'Bagging it in plastic — the whole bag gets rejected.'],
  [/battery|batteries|电池/i, 'Hazardous', 99, 'Batteries leak heavy metals and can ignite in compactor trucks.', ['Tape the terminals', 'Keep dry, store upright', 'Take to a battery collection box'], 'Tossing it in residual waste — a top cause of truck fires.'],
  [/pizza box|greasy|oily cardboard|披萨盒|油污/i, 'Residual', 92, 'Grease-soaked cardboard cannot be pulped for recycling.', ['Tear off any clean, dry lid part for recycling', 'Flatten the greasy part', 'Residual bin'], 'Recycling the whole box — one greasy box can spoil a bale.'],
  [/plastic bottle|water bottle|塑料瓶|矿泉水瓶/i, 'Recyclable', 97, 'PET bottles are the most reliably recycled plastic there is.', ['Empty and rinse quickly', 'Crush flat to save space', 'Cap back on'], 'Leaving liquid inside — it contaminates the load.'],
  [/medicine|pill|drug|expired med|药品|过期药/i, 'Hazardous', 96, 'Drugs in landfill leach into water; pharmacies take them back.', ['Keep in original packaging', 'Do not flush', 'Return to a pharmacy take-back point'], 'Flushing pills — wastewater plants cannot filter them out.'],
  [/broken mug|ceramic|porcelain|碎瓷|陶瓷/i, 'Residual', 94, 'Ceramic melts at a different temperature than glass and ruins glass recycling.', ['Wrap sharp edges in newspaper', 'Label the parcel "sharp"', 'Residual bin'], 'Putting it in the glass bin — it survives the furnace as a defect.'],
  [/cardboard|carton|纸箱|纸板/i, 'Recyclable', 95, 'Clean dry cardboard is valuable fibre — if it stays dry.', ['Flatten it', 'Remove tape and labels where easy', 'Keep under cover until collection'], 'Leaving it out in the rain — wet cardboard is worthless.'],
  [/glass bottle|jar|玻璃瓶/i, 'Recyclable', 96, 'Glass recycles forever without losing quality.', ['Rinse out residue', 'Remove metal lids to metal recycling', 'No need to remove paper labels'], 'Mixing in ceramics or mirrors — different melting point.'],
  [/phone|laptop|charger|cable|electronics|手机|充电器|数据线/i, 'Special', 95, 'E-waste holds gold, copper and lithium worth recovering.', ['Back up and wipe personal data', 'Remove the battery if it comes out', 'E-waste drop-off or retailer take-back'], 'Residual bin — the metals are lost and batteries are a fire risk.'],
  [/clothes|t-shirt|textile|旧衣服/i, 'Special', 90, 'Wearable clothes get reused; worn-out textiles become insulation.', ['Wash and dry', 'Bag shoes in pairs', 'Textile bank or charity shop'], 'Residual bin while still wearable — reuse beats recycling.'],
  [/light bulb|fluorescent|灯泡|灯管/i, 'Hazardous', 93, 'Fluorescent tubes contain mercury vapour.', ['Keep unbroken, in its sleeve if possible', 'Never crush', 'Hazardous waste point'], 'Glass bin — mercury contaminates the whole batch.'],
  [/paint|solvent|油漆/i, 'Hazardous', 94, 'Solvents and pigments poison soil and water.', ['Seal the lid tight', 'Keep upright, away from heat', 'Hazardous waste collection'], 'Pouring leftovers down the drain.'],
  [/paper|newspaper|magazine|报纸|杂志/i, 'Recyclable', 94, 'Clean paper fibre recycles 5-7 times.', ['Keep dry', 'Remove plastic wrapping', 'Stack flat'], 'Shredding everything — shredded fibre is too short to recycle well.'],
  [/can|tin|aluminium|aluminum|易拉罐/i, 'Recyclable', 97, 'Aluminium recycling saves 95% of the energy of new metal.', ['Rinse quickly', 'Crush if space is tight', 'Labels can stay on'], 'Leaving food inside — it attracts pests at the plant.'],
  [/diaper|nappy|纸尿裤/i, 'Residual', 98, 'Mixed materials plus hygiene waste — not recyclable anywhere.', ['Roll it up and seal with its tabs', 'Bag it', 'Residual bin'], 'Kitchen bin — it is not compostable, whatever the pack implies.'],
  [/cooking oil|油/i, 'Special', 92, 'Used oil clogs drains and is valuable as biodiesel feedstock.', ['Cool it down', 'Pour into a sealed bottle', 'Oil collection point'], 'Sink or toilet — one litre can pollute a million litres of water.'],
]

function toLang(item) {
  const hit = KB.find(([re]) => re.test(item))
  const [, bin, conf, why, steps, trap] = hit || [null, 'Residual', 55,
    'No exact match in the local rulebook — residual is the safe default until checked.', ['Check the packaging for a recycling mark', 'If it is mixed materials, residual bin', 'When in doubt, keep it out of recycling'], 'Wish-cycling — hoping it is recyclable contaminates real recycling.']
  const q = (s) => JSON.stringify(s)
  return `root = Verdict(${q(item)}, ${q(bin)}, ${conf}, ${q(why)}, [${steps.map(q).join(', ')}], ${q(trap)})`
}

const PRESETS = ['Banana peel', 'AA battery', 'Greasy pizza box', 'Plastic bottle', 'Expired medicine', 'Broken mug', 'Old phone charger', 'Coffee grounds']

const SORT_API = import.meta.env.VITE_SORT_API_URL || 'https://sortsnap-proxy.workers.dev/api/sort'

function App() {
  const [input, setInput] = useState('')
  const [lang, setLang] = useState('')
  const [shown, setShown] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [source, setSource] = useState('live') // 'live' | 'fallback'
  const [showCode, setShowCode] = useState(false)
  const abortRef = useRef(null)

  const systemPrompt = useMemo(() => {
    try {
      return library.prompt({
        preamble: 'You are SortSnap, a waste-sorting assistant. Answer only with a Verdict screen. ' +
          'Give exactly 3 preparation steps and one common mistake to avoid. ' +
          'Use common municipal sorting guidance; if unsure, lower the confidence instead of guessing.',
      })
    } catch { return '' }
  }, [])

  const ask = async (item) => {
    const clean = item.trim()
    if (!clean || streaming) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setStreaming(true); setShown(''); setLang(''); setSource('live')
    try {
      const res = await fetch(SORT_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item: clean, systemPrompt }),
        signal: ctrl.signal,
      })
      if (!res.ok || !res.body) throw new Error(`proxy ${res.status}`)
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''; let acc = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split('\n'); buf = lines.pop()
        for (const line of lines) {
          if (!line.startsWith('data:')) continue
          const data = line.slice(5).trim()
          if (data === '[DONE]') continue
          try {
            const delta = JSON.parse(data).choices?.[0]?.delta?.content || ''
            if (delta) { acc += delta; setShown(acc) }
          } catch { /* partial SSE frame */ }
        }
      }
      if (!acc.includes('Verdict')) throw new Error('model returned no Verdict Lang')
      setLang(acc)
    } catch (err) {
      if (err.name === 'AbortError') return
      // Live model unreachable -> clearly-labelled offline fallback.
      const fb = toLang(clean[0].toUpperCase() + clean.slice(1))
      setSource('fallback'); setLang(fb); setShown(fb)
    } finally {
      if (!ctrl.signal.aborted) setStreaming(false)
    }
  }

  useEffect(() => { ask('Greasy pizza box') }, []) // eslint-disable-line

  return (
    <main>
      <header>
        <h1>🗑️ SortSnap</h1>
        <p>Which bin? Answered as a <b>screen</b>, not a paragraph.<br />
        <small>Powered by OpenUI Lang — a live LLM streams the answer in as a real interface.</small></p>
        <p className="source-badge">{streaming ? '⏳ Asking the model…' : source === 'live' ? '🟢 Live model answer' : '🟠 Offline fallback (model unreachable — local rulebook)'}</p>
      </header>

      <form onSubmit={(e) => { e.preventDefault(); ask(input) }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type an item… e.g. greasy pizza box" aria-label="Item to sort" />
        <button type="submit" disabled={streaming}>{streaming ? 'Sorting…' : 'Sort it'}</button>
      </form>

      <div className="chips">
        {PRESETS.map((p) => <button key={p} onClick={() => { setInput(p); ask(p) }}>{p}</button>)}
      </div>

      <section className="stage" aria-live="polite">
        <Renderer response={shown} library={library} isStreaming={streaming}
          onError={(errs) => console.warn('OpenUI', errs)} />
      </section>

      <button className="code-toggle" onClick={() => setShowCode(!showCode)}>
        {showCode ? 'Hide' : 'Show'} the OpenUI Lang behind this screen
      </button>
      {showCode && (
        <div className="code-box">
          <h3>Model output (OpenUI Lang)</h3>
          <pre>{lang}</pre>
          <h3>System prompt generated from the component library</h3>
          <pre className="prompt">{String(systemPrompt).slice(0, 1200)}…</pre>
        </div>
      )}
      <footer>Built for Burn The Chat · Application track · Rules follow common municipal sorting guidance; local rules vary.</footer>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
