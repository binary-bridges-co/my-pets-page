// Without JavaScript the page is state A in both languages: true, and all a visitor needs (plan §
// Acceptance 7). Published cards need the script; A says so and how to reach the family (§15 r4: the
// chip holds the link only, so A never sends the visitor back to the tag).
import { expect, scenarios, test } from './support';

test.use({ javaScriptEnabled: false });

test('a tag link shows A in English and Spanish, with the privacy line', async ({ page, log }) => {
  const response = await page.goto(`/p/${scenarios.lost.id}#${scenarios.lost.fragments.old}`);
  expect(response?.status()).toBe(200);
  const text = (await page.textContent('main')) ?? '';
  expect(text).toContain("We can't show this card right now. Call the number engraved on the tag.");
  expect(text).toContain('No podemos mostrar esta ficha ahora. Llama al número grabado en la placa.');
  expect(text).not.toContain('NFC');
  expect(text).toContain("My Pets doesn't know when the tag is scanned.");
  await expect(page.locator('p[lang="es"]').first()).toBeVisible();
  expect(log.some((r) => r.url.startsWith('https://'))).toBe(false);
});

test('another path is the 404 notice; the homepage says what My Pets is', async ({ page }) => {
  const missing = await page.goto('/somewhere');
  expect(missing?.status()).toBe(404);
  expect(await page.textContent('main')).toContain("This isn't a My Pets tag link.");
  const home = await page.goto('/');
  expect(home?.status()).toBe(200);
  expect(await page.textContent('h1')).toContain('Every dose on time, every record yours.');
  // Nothing on the homepage needs JavaScript: every section is there.
  for (const id of ['price', 'privacy', 'roadmap', 'faq']) await expect(page.locator(`#${id}`)).toBeVisible();
});
