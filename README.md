# CallCheck — Stop "Digital Arrest" Scams While the Call Is Still On

**Live demo:** _add Cloud Run URL here_ · Built for **PromptWars x Quad Bengaluru — Fraud Shield: Fighting AI-Powered Scams**

CallCheck helps a frightened person find out within seconds whether a "police", "CBI" or "courier" call is a **Digital Arrest scam**. It also tells them exactly what to say and do next, **before any money or data is lost**.

---

## The problem

"Digital arrest" is one of the fastest-growing scams in India. A caller poses as a courier company, then hands the victim to a fake police or CBI officer on a video call. The fake officer claims:

- a parcel in the victim's name contains drugs or fake passports, or
- the victim's Aadhaar or SIM is linked to money laundering.

The victim is told they are under "digital arrest". They must stay on the call, tell no one, and move their savings to a "verification account" before a deadline.

**Digital arrest does not exist in Indian law.** Victims still lose their life savings. The scam works because people are scared, rushed and isolated, so they have no chance to check.

**CallCheck targets the hook stage.** This is the moment the scammer is building panic, often while the victim is still on the call.

## Who it is for

- Elderly parents
- First-time smartphone users
- Students and job seekers

Anyone who is scared, rushed and not tech-savvy. The whole product is designed for someone who has a scammer shouting at them on another device right now.

## What it does

1. **Tick what happened.** The user answers 10 plain-English yes/no questions, for example:
   - "Did they say you are under digital arrest?"
   - "Did they tell you not to tell your family?"

   No typing is needed.
2. **Optionally describe the call.** The user can type, paste the message, or **speak** using voice input. One-tap examples show how it works.
3. **Get a clear verdict**: 🔴 **SCAM**, 🟠 **SUSPICIOUS** or 🟢 **LOW RISK**. The verdict comes with:
   - a 0–100 risk meter and the likely scam type
   - each red flag, **quoting the exact words** the caller used and explaining why real officials never do that
   - **"What to say"**: one calm sentence the user can say out loud to end the call
   - **"What to do now"**: 2–5 concrete steps in priority order
   - one-tap **1930** (National Cyber Crime Helpline), **cybercrime.gov.in** and **Sanchar Saathi (Chakshu)** reporting links
   - a **Read aloud** button for users who struggle to read small text

An **"On the call right now?"** panel with a one-tap *Call 1930* button stays visible on every screen.

## How it works

```
 User (checklist + text/voice)
            │
            ▼
   POST /api/analyze ── validate input, size limit, rate limit
            │
     ┌──────┴────────────────────┐
     ▼                           ▼
 Rule engine                 Gemini (Google GenAI SDK)
 10 weighted red flags       structured JSON output,
 from I4C / RBI / police     scam-specific system prompt,
 advisories                  user text fenced as untrusted
     │                           │
     └──────────┬────────────────┘
                ▼
      Merge: verdict = max(rules, AI)
      AI wording only if it agrees with the final verdict,
      otherwise verified fallback advice
                │
                ▼
          Result card
```

### Safety-first design

A scam checker that wrongly says "you're safe" is worse than no checker at all, so these rules are enforced in code:

- **Rules set the minimum verdict.** A deterministic rule engine (`src/lib/rules.ts`) runs on every request. The AI can **raise** the risk level but can **never lower** it below what the rules found. Some combinations are always a scam, whatever the score says:
  - any mention of "digital arrest", or
  - an authority impersonation combined with a money demand, an OTP request, secrecy or "stay on the call".
- **The app works without the AI.** If Gemini is slow (15 s timeout), fails, or returns malformed output, CallCheck uses the rule engine and pre-written, verified advice (`src/lib/advice.ts`). The user always gets correct next steps.
- **No soft wording on a hard verdict.** If the rules escalate past the AI's verdict, the AI's (softer) text is discarded and verified advice is shown instead.
- **Prompt-injection resistant.** User text is wrapped in explicit markers and labelled as untrusted data. The system prompt tells the model never to follow instructions inside it.
- **Output sanitised.** Every AI field is type-checked, clipped to a maximum length and validated against the allowed verdicts before it reaches the page (`sanitizeAiResult`).

### Accessibility and usability

- Large tap targets, high contrast, and a **text-size toggle** that is remembered on the device
- **Voice input** (Web Speech API) and **read-aloud** results
- Very simple English, written for a frightened grandparent
- Semantic HTML, ARIA labels, focus moves to the result, and `prefers-reduced-motion` is respected
- Mobile-first layout. The emergency panel stays sticky on desktop.

### Security and privacy

- No sign-up, no database: **what the user types is not stored**
- Gemini API key is used only on the server (`server-only`) and never reaches the browser
- Per-IP rate limiting (20 requests/min) and a 16 KB request body cap
- Strict security headers: CSP, `X-Frame-Options: DENY`, HSTS, `nosniff`, and a Permissions-Policy limited to the microphone

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| AI | Google Gemini via `@google/genai`, JSON-schema structured output |
| Hosting | Google Cloud Run (Docker, Next.js standalone output) |
| Testing | Vitest |

## Project structure

```
src/
  app/
    page.tsx               Landing page, emergency panel, key facts
    api/analyze/route.ts   Analysis endpoint (validation, rate limit)
    api/health/route.ts    Health check (reports if AI is configured)
  components/
    ScamChecker.tsx        Checklist + text/voice input flow
    ResultCard.tsx         Verdict, red flags, what to say/do, read aloud
    TextSizeToggle.tsx     Large-text mode
  hooks/useSpeechRecognition.ts
  lib/
    rules.ts               Deterministic red-flag engine (the minimum verdict)
    gemini.ts              Gemini prompt, schema and client
    analyze.ts             Input validation, AI sanitising, merge logic
    advice.ts              Verified fallback advice and helplines
    rate-limit.ts          In-memory per-IP limiter
tests/                     Rules, analysis merge, Gemini prompt, API, rate limit
```

## Run locally

```bash
npm install
cp .env.example .env.local     # add GEMINI_API_KEY (https://aistudio.google.com/apikey)
npm run dev                    # http://localhost:3000
```

Without `GEMINI_API_KEY`, the app still works and uses the rule engine only.

## Tests

```bash
npm test
```

The tests cover:

- red-flag detection on real scam scripts and on safe messages
- the rule that the AI can never lower the verdict
- handling of malformed AI output and AI failures
- input validation and prompt construction
- API status codes and rate limiting

## Deploy to Google Cloud Run

```bash
gcloud run deploy callcheck \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=YOUR_KEY
```

Health check: `GET /api/health` returns `{ "status": "ok", "ai": true }`.

## Disclaimer

CallCheck gives safety guidance, not legal advice. In an emergency, call **112**. For cyber fraud, call **1930** or visit [cybercrime.gov.in](https://cybercrime.gov.in).
