import { describe, expect, it } from 'vitest';
import { DEFAULT_ADVICE } from '../src/lib/advice';
import { HINDI_SPOKEN_ADVICE, hindiReadout } from '../src/lib/advice-hi';
import type { Verdict } from '../src/lib/rules';

const VERDICTS: Verdict[] = ['SCAM', 'SUSPICIOUS', 'LOW_RISK'];

describe('Hindi spoken advice', () => {
  it.each(VERDICTS)('has complete Hindi advice for %s', (verdict) => {
    const advice = HINDI_SPOKEN_ADVICE[verdict];
    expect(advice.title).toMatch(/[ऀ-ॿ]/);
    expect(advice.summary).toMatch(/[ऀ-ॿ]/);
    expect(advice.whatToSay).toMatch(/[ऀ-ॿ]/);
    // Same number of steps as the verified English advice, so nothing is left out.
    expect(advice.whatToDoNow).toHaveLength(DEFAULT_ADVICE[verdict].whatToDoNow.length);
  });

  it.each(VERDICTS)('is written for a Hindi voice (no digits or English short forms) for %s', (verdict) => {
    const spoken = hindiReadout(verdict);
    expect(spoken).not.toMatch(/[0-9]/);
    expect(spoken).not.toMatch(/\b(OTP|PIN)\b/);
  });

  it('tells the user to hang up on a scam', () => {
    expect(hindiReadout('SCAM')).toContain('फ़ोन काट दीजिए');
  });
});
