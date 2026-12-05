import { describe, expect, it, vi } from 'vitest';
import { ProviderError, createFailoverAnalyzer, createGroqAnalyzer, parseKeys } from '@/lib/gemini';
import type { AiAnalyzer } from '@/lib/analyze';

const args = { text: 'test', confirmedFlags: [] };
const ok = (name: string): AiAnalyzer => async () => ({ verdict: 'SCAM', from: name });
const fail = (status?: number): AiAnalyzer => async () => {
  throw new ProviderError('nope', status);
};

describe('parseKeys', () => {
  it('splits on commas, spaces and newlines and removes duplicates', () => {
    expect(parseKeys('a, b\nc', 'a', undefined, '')).toEqual(['a', 'b', 'c']);
  });
});

describe('createFailoverAnalyzer', () => {
  it('returns null when no provider is configured', () => {
    expect(createFailoverAnalyzer([{ name: 'x', run: null }])).toBeNull();
  });

  it('moves to the next key on a 429 and to Groq when all Gemini keys fail', async () => {
    const chain = createFailoverAnalyzer([
      { name: 'g1', run: fail(429) },
      { name: 'g2', run: fail(500) },
      { name: 'groq', run: ok('groq'), rotate: false },
    ])!;
    await expect(chain(args)).resolves.toMatchObject({ from: 'groq' });
  });

  it('skips a rate-limited key for a minute', async () => {
    let time = 0;
    const g1 = vi.fn(fail(429));
    const chain = createFailoverAnalyzer(
      [
        { name: 'g1', run: g1 },
        { name: 'g2', run: ok('g2') },
      ],
      () => time,
    )!;
    await chain(args); // g1 gets a 429, g2 answers
    await chain(args); // starts at g2
    await chain(args); // would start at g1, but g1 is cooling down
    expect(g1).toHaveBeenCalledTimes(1);
    time = 61_000;
    await chain(args); // starts at g2
    await chain(args); // starts at g1 again: cooldown is over
    expect(g1).toHaveBeenCalledTimes(2);
  });

  it('throws when every provider fails, so the rule engine answers', async () => {
    const chain = createFailoverAnalyzer([{ name: 'g1', run: fail(429) }])!;
    await expect(chain(args)).rejects.toThrow(/All AI providers failed/);
  });
});

describe('createGroqAnalyzer', () => {
  it('parses the JSON reply and tags the provider', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: '{"verdict":"SCAM"}' } }] }), { status: 200 }),
    ) as unknown as typeof fetch;
    const groq = createGroqAnalyzer('key', 'model', fetchImpl)!;
    await expect(groq(args)).resolves.toEqual({ verdict: 'SCAM', provider: 'groq' });
  });

  it('reports the HTTP status on failure', async () => {
    const fetchImpl = vi.fn(async () => new Response('busy', { status: 429 })) as unknown as typeof fetch;
    const groq = createGroqAnalyzer('key', 'model', fetchImpl)!;
    await expect(groq(args)).rejects.toMatchObject({ status: 429 });
  });
});
