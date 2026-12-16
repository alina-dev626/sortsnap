# SortSnap 🗑️

**Which bin? Answered as a screen, not a paragraph.**

Built for **Burn The Chat** (OpenUI Buildathon) — Application track.

Type an item ("greasy pizza box", "AA battery", "expired medicine"…) and instead of a wall of text you get one screen: the right bin in its colour, a confidence score, three preparation steps, and the one mistake everyone makes with that item. You tap chips, you don't read essays.

## How it uses OpenUI

- The answer screen is an OpenUI component (`Verdict`) defined with `defineComponent` + Zod in `src/main.jsx`.
- Answers are **OpenUI Lang** strings rendered by `<Renderer>` from `@openuidev/react-lang`, streamed in character-by-character so the interface builds progressively, exactly as it would from a model.
- Click **"Show the OpenUI Lang behind this screen"** in the app to see the Lang output and the system prompt generated from the component library (`library.prompt(...)`).

This demo generates the Lang from a local rulebook (16 item families, EN + 中文 keywords) so it runs anywhere with no key. To run it on a live model instead, keep the same library and renderer and send `library.prompt(...)` as the system prompt through OpenUI Gateway:

```bash
npx @openuidev/cli@latest generate-api-key   # free key, writes THESYS_API_KEY to .env
# POST https://api.thesys.dev/v1/chat/completions  (OpenAI-compatible, free models available)
```

The model's streamed reply is OpenUI Lang; feed it to the same `<Renderer>` — nothing else changes.

## Run it

```bash
npm install
npm run dev      # local development
npm run build    # production build in dist/
```

## Notes

Sorting rules follow common municipal guidance (recyclable / kitchen / hazardous / residual / special drop-off). Local rules vary — the app says so, and unknown items default to residual with low confidence rather than wish-cycling.
