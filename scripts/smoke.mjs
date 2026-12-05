// Run against an already-started instance. This checks the real fallback without consuming AI quota.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await page.route('**/api/analyze', route => route.abort('failed'));
  await page.goto(process.env.CALLCHECK_URL || 'http://localhost:3000');
  assert.match(await page.locator('main').innerText(), /10 digital arrest tactics/);
  assert.match(await page.locator('input[type=file]').getAttribute('accept'), /application\/pdf/);
  await page.getByRole('button', { name: /Check a suspicious call/ }).click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await page.getByRole('button', { name: 'See what to do now' }).click();
  const result = page.getByRole('region', { name: 'This is likely a scam.' });
  await result.waitFor();
  assert.match(await result.locator('ol li').first().innerText(), /hang up/i);
  assert.match(await result.innerText(), /Checked with CallCheck safety rules/);
  await page.getByRole('button', { name: 'Check another call' }).click();
  await page.getByRole('button', { name: /Check a suspicious call/ }).waitFor();
  console.log('Passed: homepage, guided questions, offline verdict, first action and reset.');
} finally {
  await browser.close();
}
