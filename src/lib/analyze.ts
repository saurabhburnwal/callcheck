import { DEFAULT_ADVICE, HELPLINES } from './advice';
import { RED_FLAGS, VERDICTS, detectRedFlags, maxVerdict, type FoundFlag, type Verdict } from './rules';

export const MAX_TEXT_LENGTH = 4000;
const KNOWN_FLAG_IDS = new Set(RED_FLAGS.map((flag) => flag.id));
const VALID_VERDICTS = new Set<string>(Object.values(VERDICTS));

export interface AnalyzeInput {
  text: string;
  checklist: string[];
}

export interface DisplayFlag {
  label: string;
  quote: string | null;
  why: string;
}

export interface AiResult {
  verdict: Verdict;
  riskScore: number;
  scamType: string;
  summary: string;
  whatToSay: string;
  whatToDoNow: string[];
  redFlags: DisplayFlag[];
}

export interface AnalysisResult {
  verdict: Verdict;
  riskScore: number;
  scamType: string;
  summary: string;
  whatToSay: string;
  whatToDoNow: readonly string[];
  redFlags: DisplayFlag[];
  helplines: typeof HELPLINES;
  source: 'gemini+rules' | 'groq+rules' | 'rules';
}

/** Raw, unvalidated output from the AI model. */
export type AiRawResult = Record<string, unknown>;

export type AiAnalyzer = (args: { text: string; confirmedFlags: string[] }) => Promise<AiRawResult>;

/** Thrown for bad user input; shown to the user as a 400 response. */
export class InputError extends Error {}

/** Validates and cleans the request body. */
export function validateInput(body: unknown): AnalyzeInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new InputError('Request body must be a JSON object.');
  }
  const { text: rawText, checklist: rawChecklist = [] } = body as Record<string, unknown>;

  if (rawText !== undefined && typeof rawText !== 'string') throw new InputError('"text" must be a string.');
  const text = (rawText ?? '').replace(/\u0000/g, '').trim();
  if (text.length > MAX_TEXT_LENGTH) throw new InputError(`Please keep the text under ${MAX_TEXT_LENGTH} characters.`);

  if (!Array.isArray(rawChecklist)) throw new InputError('"checklist" must be an array.');
  const checklist = [
    ...new Set(rawChecklist.filter((id): id is string => typeof id === 'string' && KNOWN_FLAG_IDS.has(id))),
  ];

  if (!text && checklist.length === 0) {
    throw new InputError('Tell us what the caller said, or answer at least one question.');
  }
  return { text, checklist };
}

const clip = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** Keeps only well-formed fields from the AI response, so bad output cannot break the page. */
export function sanitizeAiResult(raw: unknown): AiResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.verdict !== 'string' || !VALID_VERDICTS.has(r.verdict)) return null;

  const score = typeof r.riskScore === 'number' && Number.isFinite(r.riskScore) ? r.riskScore : 0;
  const steps = Array.isArray(r.whatToDoNow) ? r.whatToDoNow : [];
  const flags = Array.isArray(r.redFlags) ? r.redFlags : [];

  return {
    verdict: r.verdict as Verdict,
    riskScore: Math.round(Math.min(100, Math.max(0, score))),
    scamType: clip(r.scamType, 120),
    summary: clip(r.summary, 500),
    whatToSay: clip(r.whatToSay, 300),
    whatToDoNow: steps.map((step) => clip(step, 200)).filter(Boolean).slice(0, 5),
    redFlags: flags
      .filter((flag): flag is Record<string, unknown> => Boolean(flag) && typeof flag === 'object')
      .map((flag) => ({ label: clip(flag.label, 120), quote: clip(flag.quote, 200) || null, why: clip(flag.why, 300) }))
      .filter((flag) => flag.label)
      .slice(0, 6),
  };
}

/** Merges rule flags and AI flags, rule flags first, skipping duplicate labels. */
function mergeFlags(ruleFlags: FoundFlag[], aiFlags: DisplayFlag[]): DisplayFlag[] {
  const merged: DisplayFlag[] = ruleFlags.map(({ label, quote, why }) => ({ label, quote, why }));
  const seen = new Set(merged.map((flag) => flag.label.toLowerCase()));
  for (const flag of aiFlags) {
    const key = flag.label.toLowerCase();
    if (!seen.has(key)) {
      merged.push(flag);
      seen.add(key);
    }
  }
  return merged.slice(0, 8);
}

/**
 * Runs the rule engine and (if available) Gemini, and combines them.
 * Safety rule: the final verdict is never less severe than the rule engine's.
 */
export async function analyze(
  input: AnalyzeInput,
  aiAnalyzer: AiAnalyzer | null,
  log: (message: string) => void = () => {},
): Promise<AnalysisResult> {
  const rules = detectRedFlags(input.text, input.checklist);
  const confirmedFlags = RED_FLAGS.filter((flag) => input.checklist.includes(flag.id)).map((flag) => flag.label);

  let ai: AiResult | null = null;
  let provider: 'gemini' | 'groq' = 'gemini';
  if (aiAnalyzer) {
    try {
      const raw = await aiAnalyzer({ text: input.text, confirmedFlags });
      ai = sanitizeAiResult(raw);
      if (raw?.provider === 'groq') provider = 'groq';
      if (!ai) log('AI returned an unusable result; using rules only.');
    } catch (error) {
      log(`AI analysis failed; using rules only: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const verdict = ai ? maxVerdict(rules.verdict, ai.verdict) : rules.verdict;
  const fallback = DEFAULT_ADVICE[verdict];
  // If the rules raised the verdict above the AI's, the AI's wording would be too soft: use the verified advice.
  const aiText = ai && ai.verdict === verdict ? ai : null;

  return {
    verdict,
    riskScore: Math.max(rules.riskScore, ai?.riskScore ?? 0),
    scamType: aiText?.scamType || (verdict === VERDICTS.LOW_RISK ? '' : 'Digital arrest / police impersonation'),
    summary: aiText?.summary || fallback.summary,
    whatToSay: aiText?.whatToSay || fallback.whatToSay,
    whatToDoNow: aiText && aiText.whatToDoNow.length >= 2 ? aiText.whatToDoNow : fallback.whatToDoNow,
    redFlags: mergeFlags(rules.flags, ai?.redFlags ?? []),
    helplines: HELPLINES,
    source: ai ? `${provider}+rules` : 'rules',
  };
}
