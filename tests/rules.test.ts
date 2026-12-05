import { describe, expect, it } from 'vitest';
import { RED_FLAGS, checklistQuestions, detectRedFlags, maxVerdict, normalize } from '@/lib/rules';
import { EXAMPLES } from '@/lib/examples';

const example = (id: string) => EXAMPLES.find((e) => e.id === id)!.text;

describe('detectRedFlags', () => {
  it('flags the classic courier + digital arrest script as SCAM with many red flags', () => {
    const result = detectRedFlags(example('courier'));
    expect(result.verdict).toBe('SCAM');
    expect(result.riskScore).toBeGreaterThanOrEqual(85);
    const ids = result.flags.map((f) => f.id);
    expect(ids).toEqual(expect.arrayContaining(['digital_arrest', 'money_demand', 'secrecy', 'stay_on_call', 'parcel_story']));
  });

  it('flags a CBI money laundering call asking for OTP as SCAM', () => {
    const result = detectRedFlags(example('cbi'));
    expect(result.verdict).toBe('SCAM');
    expect(result.flags.map((f) => f.id)).toEqual(expect.arrayContaining(['authority_impersonation', 'sensitive_data', 'threat_of_crime']));
  });

  it('treats an ordinary bank statement SMS as LOW_RISK', () => {
    const result = detectRedFlags(example('bank'));
    expect(result.verdict).toBe('LOW_RISK');
  });

  it('always marks "digital arrest" as SCAM, even alone', () => {
    expect(detectRedFlags('He said I am under digital arrest').verdict).toBe('SCAM');
    expect(detectRedFlags('DIGITALLY-ARRESTED is what they said').verdict).toBe('SCAM');
  });

  it('marks police + money demand as SCAM', () => {
    expect(detectRedFlags('Police officer asked me to transfer Rs 50,000').verdict).toBe('SCAM');
  });

  it('marks a single weaker sign as SUSPICIOUS', () => {
    expect(detectRedFlags('Someone from the police called me about something').verdict).toBe('SUSPICIOUS');
  });

  it('uses checklist answers without any text', () => {
    const result = detectRedFlags('', ['authority_impersonation', 'money_demand']);
    expect(result.verdict).toBe('SCAM');
    expect(result.flags.every((f) => f.quote === null)).toBe(true);
  });

  it('ignores unknown checklist ids', () => {
    expect(detectRedFlags('', ['not_a_flag']).verdict).toBe('LOW_RISK');
  });

  it('returns a quote from the user text for matched flags', () => {
    const flag = detectRedFlags('they want my OTP now').flags.find((f) => f.id === 'sensitive_data');
    expect(flag?.quote).toContain('OTP');
  });

  it('sorts the strongest warning first', () => {
    const result = detectRedFlags(example('courier'));
    expect(result.flags[0].id).toBe('digital_arrest');
  });
});

describe('helpers', () => {
  it('maxVerdict returns the more severe verdict', () => {
    expect(maxVerdict('LOW_RISK', 'SCAM')).toBe('SCAM');
    expect(maxVerdict('SUSPICIOUS', 'LOW_RISK')).toBe('SUSPICIOUS');
  });

  it('normalize lower-cases and unifies quotes and spaces', () => {
    expect(normalize('  Don’t   TELL  ')).toBe("don't tell");
    expect(normalize(undefined)).toBe('');
  });

  it('exposes one question per red flag without regexes', () => {
    const questions = checklistQuestions();
    expect(questions).toHaveLength(RED_FLAGS.length);
    expect(Object.keys(questions[0])).toEqual(['id', 'question']);
  });
});
