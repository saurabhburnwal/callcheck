import { describe, expect, it, vi } from 'vitest';
import { InputError, MAX_TEXT_LENGTH, analyze, sanitizeAiResult, validateInput, type AiAnalyzer } from '@/lib/analyze';

const aiReturning = (result: Record<string, unknown>): AiAnalyzer => vi.fn(async () => result);

const aiScam = {
  verdict: 'SCAM',
  riskScore: 97,
  scamType: 'Digital arrest via fake courier case',
  summary: 'This is a scam.',
  whatToSay: 'I will visit the police station. Goodbye.',
  whatToDoNow: ['Hang up.', 'Call 1930.'],
  redFlags: [{ label: 'Fake Skype interrogation', quote: 'Skype', why: 'Police do not use Skype.' }],
};

describe('validateInput', () => {
  it('accepts text and keeps only known checklist ids', () => {
    expect(validateInput({ text: '  hello  ', checklist: ['money_demand', 'bogus', 'money_demand', 5] })).toEqual({
      text: 'hello',
      checklist: ['money_demand'],
    });
  });

  it.each([
    [null, 'JSON object'],
    [[], 'JSON object'],
    [{ text: 42 }, '"text" must be a string'],
    [{ text: 'hi', checklist: 'x' }, '"checklist" must be an array'],
    [{ text: '   ' }, 'Tell us what the caller said'],
    [{ text: 'a'.repeat(MAX_TEXT_LENGTH + 1) }, 'under'],
  ])('rejects %j', (body, message) => {
    expect(() => validateInput(body)).toThrow(InputError);
    expect(() => validateInput(body)).toThrow(message);
  });
});

describe('sanitizeAiResult', () => {
  it('rejects results without a valid verdict', () => {
    expect(sanitizeAiResult(null)).toBeNull();
    expect(sanitizeAiResult({ verdict: 'MAYBE' })).toBeNull();
  });

  it('clamps scores, trims lists and drops malformed flags', () => {
    const result = sanitizeAiResult({
      verdict: 'SUSPICIOUS',
      riskScore: 250,
      whatToDoNow: ['a', 'b', 'c', 'd', 'e', 'f', 7],
      redFlags: [null, 'x', { label: '', why: 'no label' }, { label: 'Ok', why: 'fine' }],
    });
    expect(result?.riskScore).toBe(100);
    expect(result?.whatToDoNow).toHaveLength(5);
    expect(result?.redFlags).toEqual([{ label: 'Ok', quote: null, why: 'fine' }]);
  });
});

describe('analyze', () => {
  it('works with rules only when no AI is configured', async () => {
    const result = await analyze({ text: 'You are under digital arrest', checklist: [] }, null);
    expect(result.verdict).toBe('SCAM');
    expect(result.source).toBe('rules');
    expect(result.whatToDoNow.length).toBeGreaterThanOrEqual(2);
    expect(result.helplines.cyberHelpline.phone).toBe('1930');
  });

  it('uses the AI wording when the AI agrees', async () => {
    const ai = aiReturning(aiScam);
    const result = await analyze({ text: 'You are under digital arrest', checklist: ['secrecy'] }, ai);
    expect(result.source).toBe('gemini+rules');
    expect(result.scamType).toBe(aiScam.scamType);
    expect(result.redFlags.map((f) => f.label)).toContain('Fake Skype interrogation');
    expect(ai).toHaveBeenCalledWith({ text: 'You are under digital arrest', confirmedFlags: [expect.stringContaining('secret')] });
  });

  it('never lets the AI lower the rule verdict', async () => {
    const ai = aiReturning({ ...aiScam, verdict: 'LOW_RISK', riskScore: 5, summary: 'Looks fine.' });
    const result = await analyze({ text: 'CBI officer says digital arrest, transfer money now', checklist: [] }, ai);
    expect(result.verdict).toBe('SCAM');
    expect(result.summary).not.toBe('Looks fine.');
    expect(result.riskScore).toBeGreaterThanOrEqual(85);
  });

  it('lets the AI raise the verdict', async () => {
    const result = await analyze({ text: 'A man called about my account', checklist: [] }, aiReturning(aiScam));
    expect(result.verdict).toBe('SCAM');
  });

  it('falls back to rules when the AI fails', async () => {
    const log = vi.fn();
    const failing: AiAnalyzer = async () => {
      throw new Error('timeout');
    };
    const result = await analyze({ text: 'under digital arrest', checklist: [] }, failing, log);
    expect(result.verdict).toBe('SCAM');
    expect(result.source).toBe('rules');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('timeout'));
  });
});
