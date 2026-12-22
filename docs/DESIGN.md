# My Pets public page: design

Status: proposal, 9 Nov 2026. A static site: one HTML page, one stylesheet and one script, on a free host.
Plan: `.claude/PRPs/plans/phase-8-static-page.plan.md` in `binary-bridges-co/my-pets-ios` (umbrella § "Amendment round 2").
Contract: Spec §15 revision 4 (`Spec/envelope-v1.md` §15.2 r4, §15.3 r3, §15.7–§15.12 r4) and `Spec/vectors/public-card.json` version 4, copied here with a pinned commit (`test/spec/SPEC_SOURCE`). §15 r2 merged in the iOS repo on 10 Nov 2026 (8b2, iOS PR #176, vectors at `3b58a938`); r3 (11 Nov 2026, #166 (iOS)) adds the card's `v` 2 with `lost.message`, vectors at `35f790dd`; r4 (10 Dec 2026, #857 (iOS)) makes every tag link-only and removes the fragment, vectors at `36f044eb`. The page's reader runs all its `reader` cases (§12).

Reused from the archived Kotlin server (`binary-bridges-co/my-pets-server`): the page design, its states and strings in English and Spanish, the stylesheet, the fragment reader (removed with §15 r4) and the cofactorless Ed25519 verifier on vendored `@noble/ed25519`, and the server's DESIGN §7 (states, budget), §8 (headers), §10 (app links) and §12 (threats T5, T6, T8). Everything server-only (controllers, Postgres, rate limits, Traefik) is gone.

## 1. Goals and non-goals

Goals:
- `https://pets.binarybridges.co/p/<id>` shows exactly what the owner published, read from the CloudKit public database of `iCloud.co.binarybridges.pets` in the visitor's browser.
- Nothing runs on a machine Binary Bridges pays for (owner, 5 Nov 2026): static files on S3 and CloudFront, a few cents a month (`docs/RUNBOOK.md` §9), no server.
- Nothing about visitors is kept by us: no analytics, no storage, no request other than the one lookup.
- The site serves `/.well-known/apple-app-site-association`, so My Pets opens from the link.
- The same `dist/` deploys to AWS, CloudFront in front of a private S3 bucket (chosen, owner 21 Nov 2026), Cloudflare Pages, GitHub Pages or Netlify.
- `/` and `/press` are the My Pets homepage and press page (issue #8), built with Astro on the Binary Bridges design system (site surface, tokens pinned in `site/TOKENS_SOURCE`), indexable, with no script, no cookie, no storage and no request outside the site.
- `/help`, `/privacy`, `/terms` and their Spanish twins `/es/help`, `/es/privacy`, `/es/terms` (issues #9, #11) are the App Store's Support and Privacy Policy URLs and the app's Settings links. Same layout, rules and headers as `/press`; their text is the iOS repo's `Store/website/` copy, pinned in `site/src/content/legal/LEGAL_SOURCE` (`npm run check:legal`) and rendered from Markdown at build time; each names its twin with `hreflang` and links to it.

Non-goals: writes of any kind (the page holds a read-only token and the World role can only read), scan counters, maps, Apple's CloudKit JS script, fonts on the card page (only the homepage self-hosts Geist), service workers, analytics on any page.

## 2. Architecture

```mermaid
flowchart LR
  B[Finder's browser] -- "GET /p/&lt;id&gt; (HTML, CSS, JS)" --> H[Static host<br/>CloudFront + private S3]
  B -- "POST records/lookup<br/>(one request, no cookie)" --> C[api.apple-cloudkit.com<br/>public database]
  A[My Pets app] -- "save PublicLink records<br/>(owner's iCloud account)" --> C
  CDN[Apple's AASA CDN] -- "GET /.well-known/apple-app-site-association" --> H
```

`dist/` after `npm run build`:

| Path | What |
|---|---|
| `p/index.html` | The page for every `/p/*` (a 200 rewrite). Its static body is state A, in English and Spanish |
| `index.html`, `press.html` | The homepage and the press page, built by Astro from `site/` (served at `/` and `/press`) |
| `help.html`, `privacy.html`, `terms.html`, `es/` | Help, Privacy and Terms in English and, under `es/`, Spanish, built by Astro from `site/` |
| `_astro/*.css`, `_astro/*.woff2` | The homepage's stylesheets and its two Geist Latin fonts, content-hashed |
| `icon.svg`, `icon-dark.svg`, `badges/*.svg` | The Bridge cat (pinned copy of bb-context's) and Apple's official App Store badges (`site/BADGES_SOURCE`) |
| `sitemap.xml`, `robots.txt` | `/`, `/press` and the Help, Privacy and Terms pages for search engines |
| `fixture/` | Only in a `--launch=fixture` build (CI): the launch-state test media. Never in a normal build (`npm run check:no-fixture`) |
| `404.html` | "This isn't a My Pets tag link." for anything else |
| `assets/page.<hash>.js`, `assets/page.<hash>.css` | The only script and stylesheet, content-hashed |
| `.well-known/apple-app-site-association` | App links (§9) |
| `_headers`, `_redirects` | Cloudflare Pages and Netlify configuration (§8, §10), and the source the AWS configuration is generated from; never uploaded to S3 |
| `.nojekyll` | So GitHub Pages serves the dot folder |

`scripts/build.mjs` runs Astro first (it owns and empties `dist/`), then the card build, which fails if Astro wrote any path it owns. Astro's telemetry is off before Astro is imported. The homepage's launch state (App Store state and id, release date, trial length, the two prices and the launch-price end date, press address, video, screenshots) is one file, `site/src/config/launch.ts`; `--launch=fixture` builds the released state with test media for CI. The app is free to download and free for 14 days, then one payment unlocks it (#24): the price line is built from that file, the other sentences about the trial are in `src/content/en.ts`, and a trial length other than the 14 days they state fails the build. So does the `available` state without the launch price's last day (#24): a build made after the window must never show the launch price.

Source of the homepage: `site/` (`astro.config.mjs`, `src/pages/`, `src/layouts/`, `src/components/` ported from bb-homepage, `src/content/en.ts` for every word, `src/lib/launch.ts` for the launch logic, `src/styles/tokens.css` pinned from bb-context). Source of the card page: `src/` (TypeScript: `page.ts` entry, `cloudkit.ts`, `reader.ts`, `card.ts`, `link.ts`, `ed25519.ts`, `jcs.ts`, `jpeg.ts`, `render.ts`, `text.ts`, `where.ts`, `strings/{en,es}.json`), `vendor/` (pinned `@noble/ed25519`), `config/` (container, environment, token per deploy), `scripts/` (build, vendor and Spec checks, budget, headers check, local preview).

## 3. CloudKit Web Services (phase 0)

The plan's phase 0 is a spike against a real container. The Developer Program membership has expired, so it waits for the renewal at the closed beta (Q-R2-3). Until then every answer below comes from Apple's documentation, and the page is built and tested against responses shaped from it (`test/fixtures/`). Each *to verify* item is checked first thing after renewal (`docs/RUNBOOK.md` step 1), and the fixtures are replaced by recorded ones.

Sources, read 5–9 Nov 2026: CloudKit Web Services Reference (archive, last updated 2016-06-13): "Composing Web Service Requests", "Fetching Records by Record Name", "Types and Dictionaries", "Modifying Records" (error dictionary), "Error Codes"; developer.apple.com/documentation/cloudkit/obtaining-an-api-token-for-an-icloud-container; developer.apple.com/documentation/cloudkitjs.

| # | Question | From the documentation | Status |
|---|---|---|---|
| C1 | The request | `POST https://api.apple-cloudkit.com/database/1/<container>/<environment>/public/records/lookup?ckAPIToken=<token>`, body `{"records": [{"recordName": …}, …]}` (up to 200 names). `ckAPIToken` is required; `ckWebAuthToken` is optional and only for a signed-in user; a token and a server-to-server key can't be combined | Documented |
| C2 | The answer | `{"records": [ … ]}`, one entry per name asked for: a record dictionary (`recordName`, `recordType`, `recordChangeTag`, `fields`, `created`, `modified`, `deleted`) or a fetch error dictionary (`recordName`, `reason`, `serverErrorCode`, `retryAfter`, `uuid`). A field is `{value, type}`; Bytes are "a Base64-encoded string", Int64 a number | Documented. *To verify:* that a missing name is an entry with `serverErrorCode` `NOT_FOUND`; the exact `type` strings (`BYTES`, `INT64`, as CloudKit JS and the vectors use); the Base64 alphabet and padding (the page accepts standard Base64, with or without padding) |
| C3 | Request-level errors | `{uuid, serverErrorCode, reason, retryAfter?, redirectURL?}` with HTTP statuses: `ACCESS_DENIED` 403, `AUTHENTICATION_FAILED` 401, `AUTHENTICATION_REQUIRED` 421, `BAD_REQUEST` 400, `NOT_FOUND` 404, `QUOTA_EXCEEDED` 413, `THROTTLED` 429, `TRY_AGAIN_LATER` 503, `INTERNAL_ERROR` 500, `ZONE_NOT_FOUND` 404 and others | Documented. The page treats every one of them as "can't reach the card" (state E or H) and never retries |
| C4 | **Can a browser call it (CORS)?** | The documentation never says "CORS" or "browser". It says an API token is for "a website or an embedded web view", and the token's **Allowed Origins** setting ("Restrict the domains that can access your app's container using CloudKit web services") only means something for browser calls, which send `Origin`. CloudKit JS, Apple's own browser library, calls this same host from the page's origin with `XMLHttpRequest`, which a browser allows only when the answer carries CORS headers | **Inferred yes; to verify live.** The page sends a CORS-simple request (`POST` with a `text/plain;charset=UTF-8` body, the content type of Apple's own example, no custom header), so no preflight should be needed. If the live check fails: owner question Q-R2-4 |
| C5 | Rate limits | A throttle (`THROTTLED`, `retryAfter`), no published per-request price | Documented; the current limits are *to verify* in the Console's Usage page |
| C6 | What Apple logs | The Console offers developers "server log data" | *To verify:* what the Console shows for anonymous web lookups (R2.1 A6) |
| C8 | Does a record's metadata name a device? | **Yes, documented.** "Types and Dictionaries" lists `created` and `modified` on every returned record as dictionaries with `timestamp`, `userRecordName` and **`deviceID`**. So anyone who looks a record up sees when it was written, the writer's container-scoped user id (Spec §15.9: links of one owner can be tied together) and an id for the device that wrote it. The reference doesn't say what `deviceID` is (an opaque per-device id, a device name, or a fixed value) | *To verify live* (RUNBOOK step 1): the value CloudKit returns for a record the app saved. If it is a stable per-device id, two links written from one phone are tied by it as well as by `userRecordName`; if it is a device name ("Ana's iPhone"), that is personal data in a public record and goes to the owner before go-live. The page never reads or shows the metadata |
| C7 | CloudKit JS | Not deprecated, not developed. Not used: it would be a third-party script (CSP, budget, privacy) | Settled (R2.1 A7) |

Everything CloudKit-specific sits behind one function, `lookup()` in `src/cloudkit.ts`: names in, records or a failure out. The reader (§4) works on `{name, fields: {key: {type, bytes | value}}}` and doesn't know CloudKit's wire form.

## 4. The reader (Spec §15.8 r4)

The page asks for `<id>` and `<id>.1` … `<id>.7` in one lookup and, for each record found, ignores it with the first failing code:
1. **Record** (`record.invalid`): its name is one of the eight asked for (exact upper case); exactly the fields `v` (Int64 `1`), `key` (Bytes 32), `body` (Bytes 1–4096), `sig` (Bytes 64) and optionally `photo` (Bytes 1–102400); an operation (a body that is a JSON object with an `op` member) has no `photo`.
2. **Signature** (§15.4): key rules (`request.malformed`), the key's link id is the URL's (`key.mismatch`), Ed25519 over the exact body under the tag its shape calls for (`sig.invalid`), canonical JCS (`card.notCanonical`), the card table or operation shape (`card.unsupportedVersion`, `card.invalid`); an operation's `id` is the URL's id.
3. **Photo** (`photo.mismatch`, `photo.invalid`): the bytes are present when the card names one, absent when it doesn't, hash to `photo.sha256` and pass the JPEG rule with `w` and `h`. A failure drops the photo, never the card.
4. **Age**: a card or an `unpublish` whose `published` is more than 395 days before the visitor's clock is `published.stale` (exactly 395 days is accepted). A `deactivate` never ages out.

Then: any accepted `deactivate` → **deactivated**; else the greatest `published` decides (a tie goes to the operation, then to the lower name): a card → **published**, an `unpublish` → **unpublished**; nothing accepted → **not published**, with no fallback (r4). The same code runs every `reader` case of `public-card.json` in Node.

## 5. States

| # | State | When | What the visitor sees |
|---|---|---|---|
| A | Static | No JavaScript (or a script that never runs) | H's text, in English and Spanish: "We can't show this card right now. Call the number engraved on the tag." (§15 r4: the chip holds the link only, so A never sends the visitor back to the tag). While the lookup runs the script marks the page `loading` and `aria-busy`, and A's text is hidden, so a normal load never reads as a failure |
| B | Published | The reader selected a card without `lost` | "Hi, I'm Luna", the breed line, the photo (from the record's bytes as a `blob:` URL), Call / Message, Important rows, My vet, footer "Published by my family · updated 2 min ago." |
| C | Published and lost | The selected card has `lost` | B plus the lost band, the Last seen row and Send where I am. A `v` 2 card's `lost.message` (§15.3 r3) is quoted in the band under "My family says:", as plain text |
| D | Deactivated | An accepted `deactivate` | "This tag is no longer active." |
| E | Not published | No accepted record (none, only the reservation, or none that passes), or an `unpublish` decides (§15.8 r4) | "This pet's card isn't published." / "La ficha de esta mascota no está publicada.", the app's copy. No fallback |
| G | Not a tag link | The path isn't `/p/<link id>` | "This isn't a My Pets tag link." |
| H | Can't reach the card | The lookup failed (offline, timeout, CloudKit error, an answer that doesn't parse) | "We can't show this card right now. Call the number engraved on the tag." No retry |

F is gone with §15 r4 (it was the refused fragment), and E is no longer the tag's copy. The link is the path alone (§15.2 r4): a fragment on the URL (a tag written before r4, a pasted link) is never read and changes nothing, in any state.

Every state's footer carries the privacy line (owner Q-R2-2): "My Pets doesn't know when the tag is scanned. Like any website, the page's host and Apple's iCloud see the visitor's internet address."

Times: "updated N min ago" is the selected card's signed `published` against the visitor's clock; a clock behind it says "updated today". `since` and `lastSeen.at` are shown in the offset they were written in, with "today" judged in that offset.

Language: English or Spanish from `navigator.languages` (the first entry whose primary subtag is `en` or `es`; English otherwise). No cookie, no `Accept-Language` dependence. Without JavaScript, state A shows both languages, each marked with its `lang`.

## 6. What the script does (and only this)

1. Parses the id from the path (§15.2); a bad one is state G.
2. Sends **one** request (C1): `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, `cache: 'no-store'`, a 10 s `AbortSignal.timeout` where the browser has it. A fragment on the URL is never read, so it never leaves the page.
3. Runs the reader (§4) and renders B, C, D or E, or H when the lookup failed.
4. Send where I am (state C): one location fix on tap, built into an `sms:` message the finder opens and sends; nothing is sent anywhere by the page.
5. Nothing else: no storage (cookies, `localStorage`, `sessionStorage`, IndexedDB), no service worker, no prefetch, no timers beyond the request's timeout, no `innerHTML` (Trusted Types are enforced).

Every node is built with `createElement` and `textContent`; the only links are the page's own `tel:` and `sms:` for numbers that pass the digits check.

## 7. Budget (gzipped unless noted)

| Item | Budget |
|---|---|
| HTML | ≤ 4 KB |
| CSS | ≤ 6 KB |
| JS (Ed25519, JCS, reader, render, both languages) | ≤ 20 KB |
| CloudKit answer | ≤ 6 KB without a photo; the photo ≤ 100 KB |
| Requests for a published card | 4: HTML, CSS, JS, the lookup |
| Layout | 320 to 1920 px with no sideways scroll |

`scripts/check-budget.mjs` fails CI over any of the first three.

The homepage has its own rows: `index.html` and `press.html` ≤ 16 KB each; all `_astro/*.css` ≤ 15 KB; no script at all; at most two fonts, ≤ 80 KB raw together; each icon and badge by name; in a fixture build (`--launch=fixture`) the fixture media. Any other file in `dist/` fails. Real screenshots and the video get their own rows when they arrive.

## 8. Headers (`_headers`)

On every response:

```
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
X-Frame-Options: DENY
X-Robots-Tag: noindex, nofollow, noarchive
Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()
```

HTML:

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:;
  connect-src https://api.apple-cloudkit.com; font-src 'none'; form-action 'none'; frame-ancestors 'none';
  base-uri 'none'; object-src 'none'; manifest-src 'none'; require-trusted-types-for 'script'; trusted-types 'none'
Cache-Control: no-cache
```

`/`, `/press`, `/help`, `/privacy`, `/terms` and `/es/help`, `/es/privacy`, `/es/terms` replace the CSP and drop `X-Robots-Tag` (a later `_headers` rule detaches them with `! Name`, then sets its own; Pages applies rules in order):

```
Content-Security-Policy: default-src 'none'; script-src 'none'; style-src 'self'; img-src 'self'; media-src 'self';
  font-src 'self'; connect-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'; object-src 'none';
  manifest-src 'none'; require-trusted-types-for 'script'; trusted-types 'none'
Cache-Control: no-cache
```

`_astro/*` is immutable; `sitemap.xml` and `robots.txt` drop `X-Robots-Tag`. Once the app has an App Store id, the homepage carries Apple's Smart App Banner meta: Safari then asks Apple for the banner, which the page's privacy line says (`sitePrivacyLine`).

`connect-src` names the CloudKit endpoint and nothing else; `img-src blob:` is for the photo built from the record's bytes. `assets/*` get `Cache-Control: public, max-age=31536000, immutable`. The AASA file gets `Content-Type: application/json` and `Cache-Control: max-age=3600`. `scripts/check-headers.mjs` checks all of it against any base URL: the local preview, `wrangler pages dev` and the AWS emulation in CI, the CloudFront address after every deploy, and production at go-live.

## 9. App links

`/.well-known/apple-app-site-association`, served with `Content-Type: application/json`, status 200, no redirect:

```json
{"applinks":{"details":[{"appIDs":["9JB56TN367.co.binarybridges.pets"],"components":[{"/":"/p/*","comment":"collar tag and lost page"}]}]}}
```

Team ID `9JB56TN367` (Binary Bridges SAS), bundle id `co.binarybridges.pets` (owner, 4 Nov 2026). Apple's CDN fetches this file, not visitors' phones, so it reveals nothing about scans. `assetlinks.json` waits for an Android package and certificate.

## 10. Hosting

**AWS** (owner, 21 Nov 2026, in place of Cloudflare Pages, whose dashboard no longer offered a Pages project): a private S3 bucket (`production-mypets-page`) behind a CloudFront distribution for `pets.binarybridges.co`, declared in bb-infrastructure as its own stack (`aws/my-pets-page/stack.yml`, stack `my-pets-page-aws`) the way bb-sign's frontend is. DNS stays at Namecheap (two CNAME records: the certificate's validation and `pets` to the distribution). Step by step: `docs/RUNBOOK.md`.

- **One source of truth.** `src/host/_headers` and `_redirects` stay as written for Cloudflare Pages. `scripts/aws/` derives the CloudFront configuration from them and from the built pages (`npm run gen:aws`, committed as `aws/cloudfront.generated.yml`, copied verbatim into bb-infrastructure between SHA-256-stamped markers):
  - each `_headers` rule is a **cache behaviour** whose **response headers policy** carries exactly what Pages sends for that path (rules applied in order, `! Name` detaching). Policies, not a viewer-response function, because CloudFront skips viewer-response functions for status 400 and up, and the 404 page needs the headers too. Literal paths come first, then splats longest first, then `/?*` (every path but `/`, with the `/*` headers, which the 404 page also gets), then the default, which only sees `/`. The generator checks on sample paths that first-match gives every path what Pages' merging gives it, and refuses what CloudFront can't express;
  - `Content-Type` in `_headers` (the AASA file) becomes the S3 object's content type, set at upload; Cache-Control is both the policy's header and the object's metadata, so CloudFront's own cache follows it (HTML revalidates, hashed files are immutable);
  - a **viewer-request CloudFront Function** (`scripts/aws/viewer-request.js`, with the page list and the rewrites filled in) does the `/p/*` → `/p/` rewrite with status 200 and Pages' clean URLs: `/press` serves `press.html`, `/press.html`, `/press/` and `/index.html` answer 308 to the clean path. File-only behaviours (`/_astro/*`, `/assets/*`, the AASA, robots, sitemap) skip it;
  - a missing object (S3 answers 403, the bucket policy grants no listing) is `404.html` with status 404 (custom error responses).
- **Checked three ways.** `npm test` (`test/unit/aws-host.test.ts`): the committed file is current, every path's policy equals Pages' headers, the function's routes, the upload plan and the deploy commands. `npm run check:aws`: `scripts/check-headers.mjs`, unchanged, against `scripts/preview-aws.mjs`, which serves `dist/` through the generated behaviours, policies and function code. After every deploy: the same check against the live distribution.
- **Deploy** (`.github/workflows/deploy.yml`, `scripts/deploy-aws.mjs`): on `main`, GitHub OIDC to the role `github-actions-my-pets-page-deploy` (put and delete objects in the bucket, invalidate the distribution, nothing else), build with the production config, upload by content type, prune, invalidate `/*`.
- **Privacy.** No CloudFront standard or real-time logs, no S3 access logs, no cookie forwarded or set, no WAF, no analytics. What AWS processes transiently is in `docs/RUNBOOK.md` §8.
- **One environment.** One distribution, production. The development CloudKit token's allowed origin is the local preview (`http://localhost:4173`); there is no hosted preview (the `*.pages.dev` one is gone).

Portability: Cloudflare Pages reads `_headers` and `_redirects` as they are (`npm run check:pages` runs the header check on `wrangler pages dev`; `npm run preview` follows Pages' rules too, with its 308 clean URLs and its `Access-Control-Allow-Origin: *` default that `_headers` detaches). `npm run build -- --host=github-pages` writes the same files plus a `<meta>` CSP (without `frame-ancestors`, which a meta tag can't carry) and a `404.html` that is the page itself, since GitHub Pages has neither headers nor rewrites. Netlify reads the same `_redirects`; its `_headers` has no `! Name` detach, so there the homepage would keep the card's CSP (fonts blocked) and `noindex` until its rules are rewritten.

## 11. Threats

| # | Threat | Mitigation | Rest risk |
|---|---|---|---|
| T5 | XSS through card text | Text-only rendering (`textContent`), strict CSP with no inline script or style, Trusted Types, tests with hostile names | Low |
| T6 | Phishing through a crafted fragment on a real link | Gone with §15 r4: the page never reads a fragment | None |
| T8 | Visitor tracking by us | No analytics, storage or cookies; the one lookup with `credentials: 'omit'` and no referrer; no third-party asset; the host's analytics off; tests record every request | The host and Apple see the visitor's address and the link id, stated on the page (§5) |
| T16 | A forged or replayed record | §4: only the tag key's signature is accepted; the newest signed state wins; deactivate is final; 395-day age limit | A squatter on `<id>` before the reservation: the page says the card isn't published (Spec §15.11) |
| T17 | A hostile photo | Never decoded by us before the marker walk; hash and JPEG rule first; shown from a `blob:` URL only | The browser's own decoder |
| T18 | The token is abused | It reads only what is public by link; the World role can't write; Allowed Origins stops other sites embedding it | Scripts can read records by name, as anyone can |
| T19 | Supply chain | No runtime dependency but the vendored, hash-pinned `@noble/ed25519`; dev tools pinned exactly (Astro, Tailwind and their tree included, in the lock file); actions pinned by SHA. Nothing of Astro's tree ships but HTML, CSS and fonts | Standard; Astro's dev tree is large |
| T20 | The homepage leaks or tracks | No script (`script-src 'none'`), same-origin resources only, no cookie or storage; the App Store link uses `?ct=` for attribution, not a referrer; the banner request is Safari's own and disclosed | Apple sees a Safari visitor once the banner meta is set |

## 12. Spec §15 r4

`test/spec/public-card.json` is my-pets-ios `36f044eb:Spec/vectors/public-card.json` (version 4, 112 cases), pinned by SHA-256 in `test/spec/SPEC_SOURCE` and checked in CI (`npm run check:spec`; `IOS_REPO=<checkout>` also compares the bytes). `test/unit/vectors.test.ts` runs its 13 signature, 32 card and 43 reader cases through the page's own code, reads each of the 4 layout cases' link as its id, and checks the file has no `fragment` case and no chip card signature (the other 20 cases, secrets, link ids and NDEF, are for writers).

History. The page was built against the round-2 plan and the 8b2 draft; the merged r2 vectors settled every question (the record table and eight names, the body shape picking the tag, a photo beside an operation, the 395-day rule with a `deactivate` never ageing out, the selection). Revision 3 (card `v` 2 exactly when it has `lost.message`) replaced `card_version_2` with `card_version_3` and added the message cases. Revision 4 (#857 (iOS), 10 Dec 2026) makes every tag carry the link only: it removes the fragment, the chip card and its signature, the `fragment.malformed` and `fragment.unsupportedVersion` codes and their 27 cases, and adds the link's layout on each chip. The page dropped its fragment reader, the tag's copy (old E) and the refused fragment (F) with it; a link with no accepted record now says the card isn't published. No disagreement between §15 r4 and its vectors was found.

When §15 changes: copy the new file, update `SPEC_SOURCE` (commit and SHA-256), run `npm test`. If the change adds something the page shows, add a scenario in `test/support/scenarios.ts` (at the end, so the other scenarios' keys stay the same), run `npm run fixtures` and commit `test/fixtures/scenarios.json`.

## 13. Tests

- **Unit** (`npm test`, Node's test runner on esbuild bundles): the Spec vectors (`test/unit/vectors.test.ts`), the reader on synthetic records (`reader.test.ts`), the lost band's message on a fake DOM (`render.test.ts`), `cloudkit.ts` on answers shaped from the reference (`cloudkit.test.ts`), dates and languages (`text.test.ts`), and that the committed browser fixtures are current (`fixtures.test.ts`).
- **Browser** (`npm run test:e2e`, Playwright on Chromium, Firefox and WebKit): the built `dist/` served by `scripts/preview.mjs` with the host's `_headers` and `_redirects`. CloudKit is answered from `test/fixtures/scenarios.json` (generated by `npm run fixtures` from `test/support/scenarios.ts`, synthetic keys); every other request that leaves the preview is aborted. Every test fails on a CSP violation. The specs:
  - `states.spec.ts`: every state B–H, a lost card's message in English and Spanish, an old tag's fragment never read (published, not published, unpublished, deactivated and unreachable all as without it), the newest state across names, a failed photo left out, hostile text, Spanish;
  - `privacy.spec.ts`: exactly one request leaves the site (the lookup, a CORS-simple POST with no preflight, no referrer, no cookie), an old fragment in no URL or body, no cookie, `localStorage`, `sessionStorage`, IndexedDB or service worker use, only own assets, and the built script's only network call and only `https://` origin are CloudKit's;
  - `where.spec.ts`: Send where I am with a mocked location, in English and Spanish, with no request after the tap;
  - `nojs.spec.ts`: JavaScript off shows state A in both languages, with no NFC text, the 404 notice and the home;
  - `a11y.spec.ts`: axe-core with no violation on every state in light and dark, the keyboard order of state C, reduced motion;
  - `layout.spec.ts`: 320, 375, 768, 1024, 1440 and 1920 px in light and dark, no sideways scroll, the Call button on screen and at least 44 px tall;
  - `legal.spec.ts`: the six Help, Privacy and Terms pages: axe at 320 and 1024 px in both themes, no sideways scroll, language, headings, landmarks, canonical and `hreflang` twins, the language link, the footer links on every site page, the effective date, no placeholder, no script, no request outside the site, no storage.
  - `home.spec.ts`, `home-privacy.spec.ts`, `home-layout.spec.ts`, `home-a11y.spec.ts`: the homepage and `/press` content in order, the badge, banner and privacy line from the config, no request outside the site, no storage, 320 to 1920 px in both themes with 44 px standalone controls, axe at 320, 1024 and 1920 px in both themes, headings, landmarks, focus and reduced motion. They read the launch state from `test/e2e/launch-state.ts` and run twice in CI: on the normal build and with `PETS_LAUNCH=fixture` on the launch fixture build.
- **Homepage units**: `site-launch.test.ts` (validation, badge, banner and privacy line tied together, price lines around the end date, press contact), `site-copy.test.ts` (banned words and names, the proof points, roadmap and disclaimer verbatim), `site-build.test.ts` (no reserved path in `site/`, telemetry off, no colour outside the tokens, one CSP string, pinned badges, the no-fixture check).
- **Host** (`npm run check:headers`, `npm run check:pages`, `npm run check:aws`, each with `-- --launch=fixture` for the fixture build): DESIGN §8–§10 on the local preview, on `wrangler pages dev` and on the AWS emulation, the homepage, `/press`, the Help, Privacy and Terms pages in both languages, their assets, the sitemap, robots.txt and the clean-URL redirects included.
- **Tokens** (`npm run check:tokens`): the token file and the marks match `site/TOKENS_SOURCE` (`BB_CONTEXT=<checkout>` also compares the bytes).
- **Budget** (`npm run check:budget`): §7, plus a CSP with Trusted Types in the built output.

Not automated: Lighthouse's timings (the plan's LCP, CLS, INP and TBT targets). The page is one 0.7 KB HTML file, 1.6 KB of CSS and 13 KB of JS gzipped, with no font or third-party request; a Lighthouse run on the CloudFront address is part of the go-live checks.

## 14. Delivery

Decided on 2026-12-19: a spec here is built by the workspace's delivery script (`deliver`, started from `bb-context`), with the facts in `docs/agents/delivery.json`. Building by hand stays possible.

- Its check is the five commands of step 7 in `AGENTS.md`, chained.
- A cloud session has Chromium only, so there the browser tests run on Chromium. Firefox, WebKit and the host checks of §13 run in CI on the pull request, which stays the bar for a merge.
- The script merges a ticket into the spec's own branch and opens one pull request to `main`. It never merges to `main`, so it never publishes the site.
