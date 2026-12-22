// The homepage's launch logic (plan § Launch config): one config, validated, and the pure functions the
// pages render, so launch day is a one-file change proven here and in the fixture build.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIXTURE_DIR, FIXTURE_ID, fixtureConfig, realConfig, resolveConfig } from '../../site/src/config/launch';
import { badge, formatDate, type LaunchConfig, pressContact, priceLines, sitePrivacyLine, smartAppBanner, validate } from '../../site/src/lib/launch';

const NOTHING = 'This page loads nothing from other companies.';
const BANNER = "On iPhone, Safari may show Apple's App Store banner.";

const withStore = (appStore: LaunchConfig['appStore']): LaunchConfig => ({ ...realConfig, appStore });
const states: LaunchConfig[] = [
  withStore({ state: 'coming-soon' }),
  withStore({ state: 'available', id: '123456789', campaign: 'press' }),
  withStore({ state: 'available', id: '987654321' }),
  realConfig,
  fixtureConfig,
];

test('the real config starts coming soon, with nothing a visitor could follow to a dead end', () => {
  assert.deepEqual(realConfig.appStore, { state: 'coming-soon' });
  assert.equal(realConfig.releaseDate, null);
  assert.equal(realConfig.launchPrice.endsOn, null);
  assert.equal(realConfig.launchPrice.trialDays, 14);
  assert.equal(realConfig.launchPrice.price, 'US$9.99');
  assert.equal(realConfig.launchPrice.regular, 'US$19.99');
  assert.equal(realConfig.pressEmail, null, 'the press mailbox does not exist yet (owner decision 2)');
  assert.equal(realConfig.previewVideo, null);
  assert.deepEqual(realConfig.screenshots, []);
});

test('the fixture config is the released launch state, its media under the fixture folder', () => {
  assert.deepEqual(fixtureConfig.appStore, { state: 'available', id: FIXTURE_ID, campaign: 'fixture' });
  assert.match(FIXTURE_ID, /^\d+$/);
  assert.equal(FIXTURE_DIR, 'fixture');
  assert.equal(fixtureConfig.pressEmail, 'press@binarybridges.co');
  assert.ok(fixtureConfig.previewVideo);
  assert.ok(fixtureConfig.screenshots.length > 0);
  const media = [fixtureConfig.previewVideo.src, fixtureConfig.previewVideo.poster, ...fixtureConfig.screenshots.map((s) => s.src)];
  for (const src of media) assert.ok(src.startsWith(`/${FIXTURE_DIR}/`), src);
  assert.ok(fixtureConfig.launchPrice.endsOn && fixtureConfig.launchPrice.endsOn > '2099-01-01');
});

test('resolveConfig: fixture only when asked; an unknown mode fails the build', () => {
  assert.equal(resolveConfig(undefined), realConfig);
  assert.equal(resolveConfig(''), realConfig);
  assert.equal(resolveConfig('fixture'), fixtureConfig);
  assert.throws(() => resolveConfig('launch'), /PETS_LAUNCH/);
});

test('validate accepts both configs and refuses bad ids, dates, emails and media', () => {
  assert.doesNotThrow(() => validate(realConfig));
  assert.doesNotThrow(() => validate(fixtureConfig));
  const bad: [Partial<LaunchConfig>, RegExp][] = [
    [{ appStore: { state: 'available', id: 'id123' } }, /App Store id/],
    [{ appStore: { state: 'available', id: '' } }, /App Store id/],
    [{ appStore: { state: 'available', id: '123', campaign: 'a b' } }, /campaign/],
    [{ releaseDate: '2026-13-01' }, /releaseDate/],
    [{ releaseDate: 'tomorrow' }, /releaseDate/],
    [{ launchPrice: { ...realConfig.launchPrice, endsOn: '2027-02-30' } }, /endsOn/],
    // The copy says 14 days, so another length would make the page contradict itself.
    [{ launchPrice: { ...realConfig.launchPrice, trialDays: 7 as 14 } }, /trialDays/],
    [{ launchPrice: { ...realConfig.launchPrice, trialDays: undefined as unknown as 14 } }, /trialDays/],
    [{ pressEmail: 'press@' }, /pressEmail/],
    [{ pressEmail: 'press @binarybridges.co' }, /pressEmail/],
    [{ pressEmail: 'mailto:press@binarybridges.co' }, /pressEmail/],
    [{ previewVideo: { src: 'https://example.com/v.mp4', poster: '/p.png', width: 10, height: 20 } }, /same-origin/],
    [{ previewVideo: { src: '//example.com/v.mp4', poster: '/p.png', width: 10, height: 20 } }, /same-origin/],
    [{ previewVideo: { src: '/\\example.com/v.mp4', poster: '/p.png', width: 10, height: 20 } }, /same-origin/],
    [{ screenshots: [{ src: '/\\example.com/s.png', alt: 'A', width: 10, height: 20 }] }, /same-origin/],
    [{ screenshots: [{ src: '/s.png', alt: '', width: 10, height: 20 }] }, /alt/],
    [{ screenshots: [{ src: '/s.png', alt: 'A', width: 0, height: 20 }] }, /width/],
  ];
  for (const [change, message] of bad) assert.throws(() => validate({ ...realConfig, ...change }), message, JSON.stringify(change));
});

test("validate: once the app is available, the launch price's last day must be set", () => {
  const available = withStore({ state: 'available', id: '123456789' });
  // Without it, a build made after the window would still show the launch price.
  assert.throws(() => validate(available), /launchPrice\.endsOn is required once appStore is 'available'/);
  assert.doesNotThrow(() => validate({ ...available, launchPrice: { ...available.launchPrice, endsOn: '2027-03-01' } }));
  assert.doesNotThrow(() => validate(withStore({ state: 'coming-soon' })));
});

test('badge: a text label until release; Apple artwork linking to the listing after; never a pre-order', () => {
  assert.deepEqual(badge(withStore({ state: 'coming-soon' })), { kind: 'label', text: 'Coming soon to the App Store' });
  const tagged = badge(withStore({ state: 'available', id: '123456789', campaign: 'press' }));
  assert.equal(tagged.kind, 'apple');
  if (tagged.kind !== 'apple') return;
  assert.equal(tagged.href, 'https://apps.apple.com/app/id123456789?ct=press');
  // No pre-order (owner, 21 Nov 2026): no state, badge or file for it.
  for (const s of states) assert.ok(!/pre-?order/i.test(JSON.stringify(badge(s))), JSON.stringify(badge(s)));
  const get = badge(withStore({ state: 'available', id: '987654321' }));
  assert.equal(get.kind, 'apple');
  if (get.kind !== 'apple') return;
  assert.equal(get.href, 'https://apps.apple.com/app/id987654321');
  assert.equal(get.alt, 'Download on the App Store');
  assert.equal(get.light, '/badges/download-on-the-app-store-black.svg');
  assert.equal(get.dark, '/badges/download-on-the-app-store-white.svg');
  assert.ok(get.height >= 44, 'a 44 px target');
});

test('smartAppBanner: the app id once there is one, else nothing', () => {
  assert.equal(smartAppBanner(withStore({ state: 'coming-soon' })), '');
  assert.equal(smartAppBanner(withStore({ state: 'available', id: '987654321', campaign: 'x' })), 'app-id=987654321');
});

test('sitePrivacyLine names the banner exactly when the page emits it (owner decision 1)', () => {
  for (const config of states) {
    const line = sitePrivacyLine(config);
    const emitsBanner = smartAppBanner(config) !== '';
    assert.ok(line.startsWith(NOTHING), line);
    assert.equal(line.includes(BANNER), emitsBanner, `${config.appStore.state}: ${line}`);
    assert.equal(line, emitsBanner ? `${NOTHING} ${BANNER}` : NOTHING);
  }
});

test('priceLines: free for 14 days, then one payment; both prices until endsOn, the last launch-price day', () => {
  const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
  const undated = withStore({ state: 'coming-soon' });
  assert.deepEqual(priceLines(undated, at('2026-11-19')), {
    amount: 'US$9.99',
    line: 'Free for 14 days, then one payment: US$9.99 in the first 28 days from release, US$19.99 after that. No subscription and no ads.',
  });
  const dated: LaunchConfig = { ...undated, launchPrice: { ...undated.launchPrice, endsOn: '2027-03-01' } };
  const before = {
    amount: 'US$9.99',
    line: 'Free for 14 days, then one payment: US$9.99 until March 1, 2027, US$19.99 after that. No subscription and no ads.',
  };
  const after = { amount: 'US$19.99', line: 'Free for 14 days, then one payment of US$19.99. No subscription and no ads.' };
  // "until March 1" includes March 1: the regular price starts the day after.
  assert.deepEqual(priceLines(dated, at('2027-02-28')), before);
  assert.deepEqual(priceLines(dated, at('2027-03-01')), before);
  assert.deepEqual(priceLines(dated, new Date('2027-03-01T23:59:59Z')), before);
  assert.deepEqual(priceLines(dated, at('2027-03-02')), after);
  assert.deepEqual(priceLines(dated, at('2027-04-01')), after);
});

test('formatDate writes a date the US way, without a time zone shift', () => {
  assert.equal(formatDate('2027-03-01'), 'March 1, 2027');
  assert.equal(formatDate('2026-12-31'), 'December 31, 2026');
});

test('pressContact: an address only when one is set; never a placeholder', () => {
  assert.deepEqual(pressContact(realConfig), { text: 'Promo codes on request.', email: null, href: null });
  assert.deepEqual(pressContact(fixtureConfig), {
    text: 'Promo codes on request:',
    email: 'press@binarybridges.co',
    href: 'mailto:press@binarybridges.co',
  });
});
