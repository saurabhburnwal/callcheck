import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ScamChecker } from '@/components/ScamChecker';
import { ResultCard } from '@/components/ResultCard';
import { analyze } from '@/lib/analyze';

it('includes the guided path, PDF picker and AI explanation in initial HTML', () => {
  const html = renderToStaticMarkup(createElement(ScamChecker));
  expect(html).toContain('Check a suspicious call');
  expect(html).toContain('application/pdf');
  expect(html).toContain('10 digital arrest tactics');
  expect(html).toContain('AI can raise the warning level');
});

it('renders the first safety action, family support and accurate engine attribution', async () => {
  const result = await analyze({ text: 'You are under digital arrest.', checklist: [] }, null);
  const html = renderToStaticMarkup(createElement(ResultCard, { result, onReset: () => {} }));
  expect(html).toContain('This is likely a scam.');
  expect(html).toContain(result.whatToDoNow[0]);
  expect(html).toContain('Checked with CallCheck safety rules');
  expect(html).toMatch(/family/i);
  expect(html).not.toContain('role="meter"');
});
