// Run against an already-started instance. This checks the real fallback without consuming AI quota.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await page.route('**/api/analyze', route => route.abort('failed'));
  await page.goto(process.env.CALLCHECK_URL || 'http://localhost:3000');
  assert.match(await page.locator('main').innerText(), /10 digital arrest tactics/);
  assert.match(await page.locator('input[type=file]').getAttribute('accept'), /application\/pdf/);
  const pdf = await readFile(new URL('../tests/fixtures/sample-call-notice.pdf', import.meta.url));
  let postedDocument;
  await page.route('**/api/check-document', async route => {
    postedDocument = route.request().postDataJSON();
    await route.fulfill({ json: {
      verdict: 'SUSPICIOUS', riskScore: 50, documentType: '', redFlags: [], source: 'rules',
      summary: 'You can still check the call.', whatToDoNow: ['Use the Yes/No questions.'],
    } });
  });
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample-call-notice.PDF', mimeType: 'application/octet-stream', buffer: pdf,
  });
  await page.getByRole('region', { name: 'We could not assess this file.' }).waitFor();
  assert.equal(postedDocument.mimeType, 'application/pdf');
  assert.equal(postedDocument.image, pdf.toString('base64'));
  await page.getByRole('button', { name: 'Check the call with Yes/No questions' }).click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  // Focus starts on the question heading. The first Tab must reach the immediate safety action.
  const urgentAction = page.getByRole('button', { name: 'See what to do now' });
  await urgentAction.waitFor();
  await page.keyboard.press('Tab');
  assert.equal(await urgentAction.evaluate(button => button === document.activeElement), true);
  await page.keyboard.press('Enter');
  const result = page.getByRole('region', { name: 'This is likely a scam.' });
  await result.waitFor();
  assert.match(await result.locator('ol li').first().innerText(), /hang up/i);
  assert.match(await result.innerText(), /Checked with CallCheck safety rules/);
  await page.getByRole('button', { name: 'Check another call' }).click();
  await page.getByRole('button', { name: /Check a suspicious call/ }).waitFor();
  console.log('Passed: PDF upload, unreadable-file guidance, keyboard warning action, offline verdict and reset.');
} finally {
  await browser.close();
}
