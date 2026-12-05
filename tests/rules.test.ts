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

  it.each([
    'Never share your OTP.',
    'The police officer at our school said never share your OTP with anyone.',
    'Your OTP expires in five minutes.',
    'Never share your OTP. Do not read it to me.',
  ])('does not flag a credential mention or protective advice: %s', (text) => {
    expect(detectRedFlags(text).verdict).toBe('LOW_RISK');
  });

  it.each([
    ['Read me your OTP.', 'Read me your OTP'],
    ['They asked me for my OTP.', 'asked me for my OTP'],
    ['Never share your OTP. Now read me your OTP.', 'read me your OTP'],
    ['Never share your OTP with strangers. Now read it to me.', 'read it to me'],
    ['Never share your OTP. Now read me the six digits.', 'read me the six digits'],
  ])('flags the disclosure request in %s', (text, request) => {
    const result = detectRedFlags(text);
    expect(result.verdict).toBe('SUSPICIOUS');
    expect(result.flags.find(flag => flag.id === 'sensitive_data')?.quote).toContain(request);
  });

  it('keeps real coercion and checklist answers alongside safety advice', () => {
    expect(detectRedFlags('Never share your OTP. Do not tell your daughter. Keep your camera on. Move your savings into our verification account.').verdict).toBe('SCAM');
    expect(detectRedFlags('Never share your OTP.', ['sensitive_data']).verdict).toBe('SUSPICIOUS');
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
