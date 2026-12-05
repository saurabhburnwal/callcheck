import type { Verdict } from './rules';

export interface Advice {
  summary: string;
  whatToSay: string;
  whatToDoNow: readonly string[];
}

/**
 * Fixed, verified safety advice. It is shown with every result, so the user
 * always gets correct next steps even if the AI is slow or unavailable.
 */

export const HELPLINES = Object.freeze({
  cyberHelpline: { label: 'National Cyber Crime Helpline', phone: '1930' },
  reportPortal: { label: 'Report at cybercrime.gov.in', url: 'https://cybercrime.gov.in' },
  chakshu: { label: 'Report the number on Sanchar Saathi (Chakshu)', url: 'https://sancharsaathi.gov.in/sfc/' },
});

export const DEFAULT_ADVICE: Readonly<Record<Verdict, Advice>> = Object.freeze({
  SCAM: {
    summary: 'This matches a Digital Arrest scam. Real police never arrest anyone on a phone or video call, and never ask for money.',
    whatToSay: 'I will not talk on a video call. Send me a written notice and I will go to my nearest police station with my family. Goodbye.',
    whatToDoNow: [
      'Hang up the call now. You are not under arrest.',
      'Do not send any money, OTP, PIN or bank details.',
      'Call a family member or friend and tell them what happened.',
      'If you already paid, call 1930 immediately. Fast reporting can freeze the money.',
      'Report the number at cybercrime.gov.in or on Sanchar Saathi (Chakshu).',
    ],
  },
  SUSPICIOUS: {
    summary: 'Some signs of a scam are present. Do not act on this call until you have checked it yourself.',
    whatToSay: 'I will call you back after I check this with my family and the official number.',
    whatToDoNow: [
      'Do not send money or share any OTP, PIN or bank details.',
      'Hang up and call the official number yourself (from the bank card or official website), not the number that called you.',
      'Tell someone you trust about the call before doing anything.',
      'If they threaten arrest or ask for secrecy, it is a scam. Call 1930.',
    ],
  },
  LOW_RISK: {
    summary: 'We did not find clear signs of a Digital Arrest scam, but stay careful.',
    whatToSay: 'Please send me the details in writing. I will check and get back to you.',
    whatToDoNow: [
      'Never share an OTP, PIN or password with anyone, even if they say they are from the police or bank.',
      'If anyone threatens arrest or asks for money later, hang up and call 1930.',
    ],
  },
});
