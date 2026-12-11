// Every state of docs/DESIGN.md §5 from the recorded CloudKit answers, in Chromium, Firefox and WebKit.
import { expect, fakeNetwork, mainText, NOW, open, scenarios, state, test } from './support';

test('B: a published card, with its photo from the record\'s bytes', async ({ page }) => {
  await open(page, 'published');
  expect(await state(page)).toBe('published');
  const text = await mainText(page);
  for (const t of ["Hi, I'm Test Dog", 'Mixed · I have a family waiting for me', 'Published by my family · updated 2 min ago.', "The family's address isn't shown.", 'Chicken', 'Ear drops', 'Can skip a day', '000 000 000 000 001 · any vet can read it', 'Test Clinic']) {
    expect(text).toContain(t);
  }
  expect(text).toContain("My Pets doesn't know when the tag is scanned.");
  expect(text).not.toContain('I got lost');
  const img = page.locator('img.photo');
  await expect(img).toHaveAttribute('src', /^blob:/);
  await expect(img).toHaveAttribute('alt', 'Photo of Test Dog');
  expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(64);
  await expect(page.locator('a.button.primary')).toHaveAttribute('href', 'tel:+15550100');
  await expect(page.locator('a[href="sms:+15550100"]')).toHaveCount(1);
  await expect(page.locator('a[href="tel:+15550101"]')).toHaveText('Call Alex (Sister)');
  await expect(page).toHaveTitle('Test Dog · My Pets');
  await expect(page.locator('#where')).toHaveCount(0);
});

test('C: a lost card shows the band, Last seen and Send where I am', async ({ page }) => {
  await open(page, 'lost');
  expect(await state(page)).toBe('lost');
  const text = await mainText(page);
  expect(text).toContain("I got lost and they're looking for me");
  expect(text).toContain('Since today, 4 Nov, near Test Park. Please let my family know.');
  expect(text).toContain('Red collar');
  expect(text).toContain('Last seen');
  expect(text).toContain('near the gate · today, 6:40 AM');
  await expect(page.locator('#where')).toBeVisible();
  await expect(page.locator('.lost-message')).toHaveCount(0);
});

test('C: a lost card with the family\'s message (§15.3 r3) quotes it in the band, as text', async ({ page }) => {
  await open(page, 'lostMessage');
  expect(await state(page)).toBe('lost');
  const said = page.locator('.lost-band figure.lost-message');
  await expect(said.locator('figcaption')).toHaveText('My family says:');
  await expect(said.locator('blockquote')).toHaveText("“She's shy, please don't chase her. Call us, there's a reward.”");
  await expect(said.locator('a, img, b')).toHaveCount(0);
  expect(await mainText(page)).toContain("I got lost and they're looking for me");
});

test('D: deactivated under a successor name wins over a newer card, and ignores an old fragment', async ({ page }) => {
  await open(page, 'deactivated', 'old');
  expect(await state(page)).toBe('deactivated');
  expect(await mainText(page)).toContain('This tag is no longer active.');
  expect(await page.content()).not.toContain('Tag Dog');
});

test('not published: no record, an unpublish or forged-only records say the card isn\'t published (§15.8 r4)', async ({ page }) => {
  for (const name of ['notFound', 'unpublished', 'forgedOnly'] as const) {
    await open(page, name);
    expect(await state(page), name).toBe('not-published');
    expect(await mainText(page), name).toContain("This pet's card isn't published.");
    expect(await page.content()).not.toContain('Forged Dog');
  }
});

test('an old tag\'s fragment is never read: not published stays not published, with nothing from it', async ({ page }) => {
  for (const fragment of ['old', 'oldLinkOnly', 'malformed']) {
    for (const name of ['notFound', 'unpublished'] as const) {
      await open(page, name, fragment);
      expect(await state(page), `${name} #${fragment}`).toBe('not-published');
      expect(await mainText(page)).toContain("This pet's card isn't published.");
      expect(await page.content()).not.toContain('Tag Dog');
      await expect(page.locator('body')).not.toHaveAttribute('data-fragment');
    }
  }
});

test('a published card shows the same with or without an old fragment', async ({ page }) => {
  await open(page, 'published', 'old');
  expect(await state(page)).toBe('published');
  const text = await mainText(page);
  expect(text).toContain("Hi, I'm Test Dog");
  expect(text).not.toContain('Tag Dog');
});

test('H: CloudKit can\'t be reached, with or without an old fragment', async ({ page }) => {
  for (const name of ['throttled', 'malformed'] as const) {
    for (const fragment of [undefined, 'old']) {
      await open(page, name, fragment);
      expect(await state(page), `${name} ${fragment ?? ''}`).toBe('unavailable');
      expect(await mainText(page)).toContain("We can't show this card right now. Call the number engraved on the tag.");
      expect(await page.content()).not.toContain('Tag Dog');
    }
  }
});

test('G: a path that isn\'t a link id', async ({ page }) => {
  await open(page, 'not-a-tag-link');
  expect(await state(page)).toBe('not-a-tag');
  expect(await mainText(page)).toContain("This isn't a My Pets tag link.");
});

test('the newest signed state wins across names; a photo that fails is left out', async ({ page }) => {
  await open(page, 'newerSuccessor');
  expect(await mainText(page)).toContain("Hi, I'm New Dog");
  await open(page, 'photoMismatch');
  expect(await state(page)).toBe('published');
  await expect(page.locator('img')).toHaveCount(0);
});

test('hostile card text stays text; a phone that fails the check gets no link', async ({ page }) => {
  const hostile = '<img src=x onerror=alert(1)>';
  await open(page, 'hostile');
  await expect(page.locator('h1')).toHaveText(`Hi, I'm ${hostile}`);
  await expect(page.locator('main img')).toHaveCount(0);
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(2); // the alternate and the vet, not "1+2+3"
  expect(await mainText(page)).toContain('1+2+3');
});

test('Spanish for a Spanish browser: a card, and a card that isn\'t published', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: 'es-CO' });
  await fakeNetwork(context, baseURL as string, []);
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  await open(page, 'published');
  expect(await page.getAttribute('html', 'lang')).toBe('es');
  const text = await mainText(page);
  expect(text).toContain('Hola, soy Test Dog');
  expect(text).toContain('Llama a mi familia');
  expect(text).toContain('My Pets no sabe cuándo se escanea la placa.');
  await open(page, 'notFound', 'old');
  expect(await state(page)).toBe('not-published');
  expect(await mainText(page)).toContain('La ficha de esta mascota no está publicada.');
  await context.close();
});

test('Spanish: the family\'s message', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: 'es-CO' });
  await fakeNetwork(context, baseURL as string, []);
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  await open(page, 'lostMessage');
  await expect(page.locator('.lost-message figcaption')).toHaveText('Mi familia dice:');
  await expect(page.locator('.lost-message blockquote')).toHaveText("«She's shy, please don't chase her. Call us, there's a reward.»");
  await context.close();
});

test('while the lookup runs, A\'s "can\'t show" text is hidden and the page is busy; then the card shows', async ({ page, context }) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((r) => (release = r));
  // Holds the lookup until the loading state has been checked, then lets the fake CloudKit answer.
  await context.route('https://api.apple-cloudkit.com/**', async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto(`/p/${scenarios.published.id}`);
  await page.waitForFunction(() => document.body.dataset.state === 'loading');
  await expect(page.locator('main h1')).toBeHidden();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'true');
  release();
  await page.waitForFunction(() => document.body.dataset.state === 'published');
  await expect(page.locator('main')).not.toHaveAttribute('aria-busy');
});
