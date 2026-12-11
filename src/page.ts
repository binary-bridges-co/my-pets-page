// The page's only script (DESIGN §6). The static HTML is state A in both languages; this picks the
// visitor's language, checks the path's link id, sends the one lookup to CloudKit, runs the reader
// (§15.8 r4) and shows the result. No storage, no retry. The link is the path alone (§15.2 r4): a
// fragment on the URL is never read, so it can neither show nor refuse anything.
import { type CloudKitConfig, lookup } from './cloudkit';
import { pickLanguage, STRINGS } from './lang';
import { pathLinkId } from './link';
import { type Outcome, readRecords, recordNames } from './reader';
import { type PhotoView, showNotice, showPublished } from './render';
import { wireSendWhere } from './where';

const CONFIG: CloudKitConfig = __CLOUDKIT__;

function photoView(o: Extract<Outcome, { state: 'published' }>): PhotoView | undefined {
  if (!o.photo || !o.card.photo) return undefined;
  const url = URL.createObjectURL(new Blob([Uint8Array.from(o.photo)], { type: 'image/jpeg' }));
  return { url, width: o.card.photo.w, height: o.card.photo.h };
}

async function start(): Promise<void> {
  const main = document.getElementById('card');
  if (!main) return;
  const lang = pickLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]);
  const s = STRINGS[lang];
  document.documentElement.lang = lang;
  const id = pathLinkId(location.pathname);
  if (!id) {
    showNotice(main, 'not-a-tag', s.notATag, s);
    return;
  }
  // While the lookup runs, A's "can't show" text is hidden (page.css) so it never reads as a failure;
  // it stays for a visitor whose script never runs. Every state's swap clears both marks.
  document.body.dataset.state = 'loading';
  main.setAttribute('aria-busy', 'true');
  const found = await lookup(recordNames(id), CONFIG);
  if (!found.ok) {
    document.body.dataset.lookup = 'failed';
    showNotice(main, 'unavailable', s.unavailable, s, true);
    return;
  }
  const outcome = await readRecords(id, found.records, Date.now());
  // The reader's outcome, for tests and for anyone reading the page; never sent anywhere.
  document.body.dataset.lookup = outcome.state;
  if (outcome.state === 'deactivated') showNotice(main, 'deactivated', s.deactivated, s, true);
  else if (outcome.state === 'published') {
    const photo = photoView(outcome);
    showPublished(main, outcome.card, Date.parse(outcome.published), Date.now(), s, photo);
    if (photo) {
      const img = main.querySelector('img.photo');
      const revoke = (): void => URL.revokeObjectURL(photo.url);
      img?.addEventListener('load', revoke, { once: true });
      img?.addEventListener('error', revoke, { once: true });
    }
    wireSendWhere();
  } else {
    // §15.8 r4: an unpublish shows nothing and no accepted record is "not published"; both say the
    // card isn't published, as the app does, with no fallback.
    showNotice(main, 'not-published', s.notPublished, s, true);
  }
}

start().catch(() => {
  // Something unexpected after the page started: say we can't show the card, never leave A's text.
  document.body.dataset.lookup = 'error';
  const main = document.getElementById('card');
  const s = STRINGS[pickLanguage(navigator.languages?.length ? navigator.languages : [navigator.language])];
  if (main) showNotice(main, 'unavailable', s.unavailable, s, true);
});
