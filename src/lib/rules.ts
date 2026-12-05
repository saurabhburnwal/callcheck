/**
 * Rule-based Digital Arrest red-flag detector.
 *
 * This runs on every request, before and alongside Gemini. It is the safety
 * floor: the AI can raise the risk level but never lower it below what these
 * rules find. It also keeps the app useful if the AI service is unavailable.
 *
 * Each rule describes one well-known tactic used in "digital arrest" scams in
 * India, based on public advisories from I4C (Ministry of Home Affairs),
 * the RBI and state police cyber cells.
 */

export type Verdict = 'SCAM' | 'SUSPICIOUS' | 'LOW_RISK';

export interface RedFlagRule {
  id: string;
  label: string;
  why: string;
  weight: number;
  question: string;
  patterns: RegExp[];
}

export interface FoundFlag {
  id: string;
  label: string;
  why: string;
  quote: string | null;
}

export interface RuleResult {
  verdict: Verdict;
  riskScore: number;
  flags: FoundFlag[];
}

// Match disclosure requests and common ways users report them ("they asked for my OTP").
const CREDENTIAL = String.raw`(?:otp|pin|cvv|password|one[- ]time (?:password|code)|verification code|(?:six|6)[- ]digits?(?: code)?)\b`;
const CREDENTIAL_REQUEST = new RegExp(
  String.raw`\b(?:read(?: out)?|share|give|send|tell|provide|confirm|disclose|ask(?:ed)? (?:me |us )?for|want(?:ed)?|need(?:ed)?) (?:me |us |them )?(?:your |my |the |an? )?` + CREDENTIAL,
);
const PROTECTIVE_ADVICE = new RegExp(
  String.raw`\b(?:never|do not|don't|dont|not to|should not|shouldn't|must not) (?:share|give|read(?: out)?|send|tell|disclose|provide) (?:anyone |anybody |me |us |them )?(?:your |my |the |an? |any )?` + CREDENTIAL,
  'g',
);

export const RED_FLAGS: readonly RedFlagRule[] = Object.freeze([
  {
    id: 'digital_arrest',
    label: 'They say you are under "digital arrest"',
    why: 'There is no such thing as "digital arrest" in Indian law. No police officer can arrest you over a phone or video call.',
    weight: 50,
    question: 'Did they say you are under "digital arrest" or "house arrest"?',
    patterns: [/digital(ly)?[\s-]*arrest/, /house[\s-]*arrest/, /online[\s-]*arrest/, /virtual(ly)?[\s-]*arrest/, /under arrest/],
  },
  {
    id: 'money_demand',
    label: 'They are asking you to send money',
    why: 'Police, CBI, courts and the RBI never ask you to transfer money to "verify" your account or to "clear your name".',
    weight: 40,
    question: 'Did they ask you to send money or pay a fine?',
    patterns: [
      /transfer/, /\bpay(ment)?\b/, /deposit/, /\bfine\b/, /penalty/, /\bbail\b/,
      /safe (bank )?account/, /verification (account|amount|purpose)/, /rbi (account|verification)/,
      /\bupi\b/, /\bneft\b/, /\brtgs\b/, /\bimps\b/, /fixed deposit/, /\bfd\b/, /\bsavings\b/,
      /refund(ed)? after/, /security (amount|deposit)/, /\brs\.?\s?\d/, /₹\s?\d/, /\d+\s?(lakh|crore)/,
    ],
  },
  {
    id: 'authority_impersonation',
    label: 'Caller claims to be police, CBI or another agency',
    why: 'Scammers pretend to be officers from the police, CBI, ED, customs, NCB, TRAI or RBI to scare you. Real agencies send written notices; they do not interrogate you on video calls.',
    weight: 20,
    question: 'Did the caller say they are police, CBI, a court, or another government office?',
    patterns: [
      /\bpolice\b/, /\bcbi\b/, /\bed\b/, /enforcement directorate/, /\bcustoms\b/, /narcotics/, /\bncb\b/,
      /\btrai\b/, /\brbi\b/, /reserve bank/, /income tax/, /cyber (cell|crime|police)/, /crime branch/,
      /supreme court/, /high court/, /\bjudge\b/, /magistrate/, /\bdot\b/, /department of telecom/,
      /\bofficer\b/, /\binspector\b/, /\bips\b/, /\bdcp\b/, /\bsp\b/,
    ],
  },
  {
    id: 'stay_on_call',
    label: 'They want you to stay on the call or keep your camera on',
    why: 'Keeping you on a video call for hours is how scammers stop you from thinking, checking, or asking anyone for help.',
    weight: 25,
    question: 'Did they tell you to stay on the video call and not leave?',
    patterns: [
      /(stay|remain|be) on (the )?(video )?call/, /keep (your |the )?(camera|video) on/,
      /(do not|don't|dont|never) (disconnect|cut|hang up|end the call|leave)/, /\bskype\b/,
      /video call/, /(don't|do not|dont) (go|step) out/, /stay in (the |your )?room/, /under (surveillance|monitoring)/,
    ],
  },
  {
    id: 'secrecy',
    label: 'They told you to keep it a secret',
    why: 'Scammers isolate you from family and friends, because one phone call to someone you trust ends the scam.',
    weight: 25,
    question: 'Did they tell you not to tell your family or your bank?',
    patterns: [
      /(don't|do not|dont|never|must not|mustn't|should not|shouldn't|cannot|can't|not to) (tell|inform|share|discuss|speak)/,
      /keep (it |this )?(a )?secret/,
      /confidential/, /national secret/, /official secrets/, /secret (case|investigation)/,
      /(tell|inform) (no ?one|anybody|anyone)/,
    ],
  },
  {
    id: 'threat_of_crime',
    label: 'They accuse you of a serious crime',
    why: 'A sudden accusation of money laundering, drugs or terror funding is designed to panic you. Real cases come with written notices, not phone calls.',
    weight: 20,
    question: 'Did they say your name, Aadhaar or bank account is linked to a crime?',
    patterns: [
      /money[\s-]*laundering/, /\bpmla\b/, /drugs?\b/, /\bmdma\b/, /narcotic/, /terror/, /hawala/,
      /arrest warrant/, /\bwarrant\b/, /\bfir\b/, /case (is |has been )?(registered|filed)/,
      /(aadhaar|aadhar|pan|sim|account|number) (is |was |has been )?(used|linked|misused|involved)/,
      /illegal/, /\bjail\b/, /\bprison\b/, /human trafficking/, /\bcrime\b/,
    ],
  },
  {
    id: 'parcel_story',
    label: 'A story about an illegal parcel or courier',
    why: 'The "your parcel has drugs or fake passports" story is the most common way digital arrest scams begin.',
    weight: 15,
    question: 'Did they talk about a parcel or courier with drugs or illegal things in it?',
    patterns: [/\bparcel\b/, /\bcourier\b/, /\bfedex\b/, /\bdhl\b/, /\bpackage\b/, /\bshipment\b/, /fake passports?/],
  },
  {
    id: 'sensitive_data',
    label: 'They want your OTP, Aadhaar, bank details or screen access',
    why: 'No officer or bank ever needs your OTP, PIN, CVV or remote access to your phone. Sharing them lets scammers empty your account.',
    weight: 30,
    question: 'Did they ask for an OTP, PIN, bank details, or to install an app?',
    patterns: [
      CREDENTIAL_REQUEST,
      /\b(?:what(?:'s| is)|i need|we need) (?:your|the) (?:otp|pin|cvv|password|verification code)\b/, /bank (details|account number|statement)/, /aadhaar (number|card|details)/,
      /anydesk/, /teamviewer/, /screen ?shar/, /(download|install) (an |the |this )?app/, /net ?banking/,
    ],
  },
  {
    id: 'urgency',
    label: 'They are rushing you with a deadline',
    why: 'Deadlines like "within 2 hours" are meant to stop you from thinking clearly or checking with anyone.',
    weight: 10,
    question: 'Are they rushing you to act fast?',
    patterns: [
      /immediately/, /right now/, /\burgent/, /within (\d+|one|two|few) (minutes?|hours?)/,
      /\bnow or\b/, /last (chance|warning)/, /\btoday itself\b/, /before (the )?(end of|evening|tonight)/,
    ],
  },
  {
    id: 'fake_documents',
    label: 'They sent "official" documents, uniforms or ID cards',
    why: 'Fake arrest warrants, court orders and ID cards are easy to make. Showing a uniform or a police-station background on video proves nothing.',
    weight: 15,
    question: 'Did they show a police uniform, ID card, or an arrest or court paper?',
    patterns: [
      /(arrest|court|official|supreme court) (warrant|order|letter|notice)/, /\bid card\b/, /\buniform\b/,
      /police station (background|setup)/, /(sent|send|shared) (on|via|through) whatsapp/, /\bstamp\b/, /\bseal\b/,
    ],
  },
]);

const FLAG_BY_ID = new Map<string, RedFlagRule>(RED_FLAGS.map((flag) => [flag.id, flag] as const));

export const VERDICTS = Object.freeze({
  SCAM: 'SCAM',
  SUSPICIOUS: 'SUSPICIOUS',
  LOW_RISK: 'LOW_RISK',
} as const satisfies Record<Verdict, Verdict>);

const VERDICT_RANK: Record<Verdict, number> = { LOW_RISK: 0, SUSPICIOUS: 1, SCAM: 2 };

/** Returns the more severe of two verdicts. */
export function maxVerdict(a: Verdict, b: Verdict): Verdict {
  return VERDICT_RANK[a] >= VERDICT_RANK[b] ? a : b;
}

/** Lower-cases and collapses whitespace and curly quotes so patterns match reliably. */
export function normalize(text: unknown): string {
  return tidy(text).toLowerCase();
}

/** Unifies curly quotes and whitespace but keeps the user's casing, for display. */
function tidy(text: unknown): string {
  return String(text ?? '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Returns a short piece of the text around the match, for showing the user. */
function excerpt(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 30);
  const end = Math.min(text.length, index + length + 30);
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

/**
 * Scans text and checklist answers for digital arrest red flags.
 *
 * @param text What the caller said or sent, in the user's words.
 * @param checklist IDs of red flags the user confirmed with "Yes".
 */
export function detectRedFlags(text = '', checklist: readonly string[] = []): RuleResult {
  const display = tidy(text);
  const normalized = display.toLowerCase();
  // Show quotes in the user's own casing when lower-casing kept the length (true for English text).
  const quoteSource = normalized.length === display.length ? display : normalized;
  const found = new Map<string, FoundFlag>();

  // Mask only the warning itself. Keep offsets intact for quotes and evaluate later demands.
  const mask = (warning: string) => ' '.repeat(warning.length);
  const contextualText = normalized.replace(PROTECTIVE_ADVICE, mask);
  for (const flag of RED_FLAGS) {
    for (const pattern of flag.patterns) {
      const match = pattern.exec(contextualText);
      if (match) {
        found.set(flag.id, { id: flag.id, label: flag.label, why: flag.why, quote: excerpt(quoteSource, match.index, match[0].length) });
        break;
      }
    }
  }

  if (contextualText !== normalized) {
    // "Never share your OTP with strangers. Now read it to me."
    const remainingText = contextualText.replace(/\b(?:never|do not|don't|dont|not to) (?:read|send|give|tell|share) it (?:to|with) (?:me|us)\b/g, mask);
    const demand = /\b(?:read|send|give|tell|share) (?:it|that code) (?:to|with) (?:me|us)\b/.exec(remainingText);
    if (demand && !found.has('sensitive_data')) {
      const { id, label, why } = FLAG_BY_ID.get('sensitive_data')!;
      found.set(id, { id, label, why, quote: excerpt(quoteSource, demand.index, demand[0].length) });
    }
    // An authority mentioned only as the source of safety advice is insufficient evidence.
    if (found.size === 1 && found.has('authority_impersonation') && checklist.length === 0) {
      found.delete('authority_impersonation');
    }
  }

  for (const id of checklist) {
    const flag = FLAG_BY_ID.get(id);
    if (flag && !found.has(id)) {
      found.set(id, { id: flag.id, label: flag.label, why: flag.why, quote: null });
    }
  }

  const ids = new Set(found.keys());
  const riskScore = Math.min(100, [...ids].reduce((sum, id) => sum + (FLAG_BY_ID.get(id)?.weight ?? 0), 0));

  // Combinations that are always a scam, whatever the score says.
  const alwaysScam =
    ids.has('digital_arrest') ||
    (ids.has('authority_impersonation') && (ids.has('money_demand') || ids.has('sensitive_data') || ids.has('secrecy') || ids.has('stay_on_call')));

  let verdict: Verdict = VERDICTS.LOW_RISK;
  if (alwaysScam || riskScore >= 50) verdict = VERDICTS.SCAM;
  else if (riskScore >= 20) verdict = VERDICTS.SUSPICIOUS;

  return {
    verdict,
    riskScore: verdict === VERDICTS.SCAM ? Math.max(riskScore, 85) : riskScore,
    flags: [...found.values()].sort((a, b) => (FLAG_BY_ID.get(b.id)?.weight ?? 0) - (FLAG_BY_ID.get(a.id)?.weight ?? 0)),
  };
}

/** The yes/no questions shown in the Quick Check, without the regex patterns. */
export function checklistQuestions(): Array<{ id: string; question: string }> {
  return RED_FLAGS.map(({ id, question }) => ({ id, question }));
}
