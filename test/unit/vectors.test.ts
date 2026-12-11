// The page's verifier and reader against Spec/vectors/public-card.json (the copy in test/spec, see
// SPEC_SOURCE), Spec §15 r4: every signature, card and reader case gives its declared result, and the
// page reads each layout's link (a bare link, no fragment) as its id.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import vectors from '../spec/public-card.json';
import { checkCard, readSigned } from '../../src/card';
import { keyPassesRules, verifyStrict } from '../../src/ed25519';
import { hex } from '../../src/ed25519';
import { linkIdOf, pathLinkId, signedMessage } from '../../src/link';
import { type FieldValue, readRecords, type ReaderRecord } from '../../src/reader';
import { fromBase64Url } from '../support/base64url';

export interface Case {
  name: string;
  kind: string;
  expect: string;
  error?: string;
  [k: string]: unknown;
}

// Revision 4 removes the chip card's tag: a signature case names `card` or `operation` only.
const TAGS: Record<string, string> = {
  card: 'mypets/public-card/v1',
  operation: 'mypets/public-card-op/v1',
};

export function fromHex(text: string): Uint8Array {
  return Uint8Array.from(text.match(/../g) ?? [], (b) => parseInt(b, 16));
}

const cases = (vectors as { cases: Case[] }).cases;
const want = (c: Case): string => (c.expect === 'valid' ? 'valid' : (c.error as string));

async function signature(c: Case): Promise<string> {
  const key = fromHex(c.keyHex as string);
  const sig = fromBase64Url(c.sig as string);
  if (!keyPassesRules(key) || !sig || sig.length !== 64) return 'request.malformed';
  if ((await linkIdOf(key)) !== c.id) return 'key.mismatch';
  const tag = TAGS[c.tag as string];
  assert.ok(tag, `unknown tag ${String(c.tag)}`);
  return (await verifyStrict(key, signedMessage(tag, fromHex(c.messageHex as string)), sig)) ? 'valid' : 'sig.invalid';
}

function kind(name: string, min: number, run: (c: Case) => Promise<string> | string, expected: (c: Case) => string = want): void {
  const of = cases.filter((c) => c.kind === name);
  test(`public-card.json has at least ${min} ${name} cases`, () => assert.ok(of.length >= min, `${of.length}`));
  for (const c of of) test(`${name}: ${c.name}`, async () => assert.equal(await run(c), expected(c)));
}

kind('signature', 13, signature);
// A card case reads as a record's card (§15.3); there is no chip card any more (§15.5 removed in r4).
kind('card', 32, (c) => {
  const read = readSigned(new TextEncoder().encode(c.input as string), (parsed) => checkCard(parsed));
  return typeof read === 'string' ? read : 'valid';
});

// The link on each chip (§15.2 r4): the bare link, which the page reads as the case's id. The invalid
// layout (a link too long for its chip, card.tooBig) is for writers.
const layouts = cases.filter((c) => c.kind === 'layout' && c.expect === 'valid');
test('public-card.json has at least 3 valid layout cases', () => assert.ok(layouts.length >= 3, `${layouts.length}`));
for (const c of layouts) {
  test(`layout: ${c.name}`, () => {
    const url = new URL(c.url as string);
    assert.equal(url.hash, '', 'a tag link has no fragment');
    assert.equal(url.host, c.domain);
    assert.equal(pathLinkId(url.pathname), c.id);
  });
}

// §15.8's reader cases (public-card.json version 4, §15 r4; the card of §15.3 r3): the records of one lookup, as CloudKit fields
// with `valueHex` for Bytes, and what the page shows.
interface VectorField {
  type: string;
  value?: unknown;
  valueHex?: string;
}

function toReaderRecord(r: { name: string; fields: Record<string, VectorField> }): ReaderRecord {
  const fields: Record<string, FieldValue> = {};
  for (const [k, f] of Object.entries(r.fields)) {
    fields[k] = f.valueHex !== undefined ? { type: f.type, bytes: fromHex(f.valueHex) } : { type: f.type, value: f.value };
  }
  return { name: r.name, fields };
}

/** JSON with every object's members sorted, at every depth, so equal values give equal text. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

const ERRORS: Record<string, string> = { notPublished: 'link.notPublished', unpublished: 'link.unpublished', deactivated: 'link.deactivated' };

/** The reader's outcome in the vector's own terms, so one deepEqual compares every member the case pins. */
async function reader(c: Case): Promise<string> {
  const records = (c.records as { name: string; fields: Record<string, VectorField> }[]).map(toReaderRecord);
  const o = await readRecords(c.id as string, records, Date.parse(c.now as string));
  const got: Record<string, unknown> = { state: o.state, rejected: o.rejected };
  if (o.state !== 'notPublished') Object.assign(got, { recordName: o.recordName, published: o.published });
  if (o.state === 'published') {
    got.cardHex = hex(o.cardBytes);
    if (o.photoError) got.photoError = o.photoError;
    if (o.photo) got.photoSha256 = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(o.photo))));
  } else {
    got.error = ERRORS[o.state];
  }
  return canonical(got);
}

function readerExpected(c: Case): string {
  const want: Record<string, unknown> = { state: c.state, rejected: c.rejected };
  for (const k of ['recordName', 'published', 'cardHex', 'photoError', 'photoSha256', 'error']) if (c[k] !== undefined) want[k] = c[k];
  return canonical(want);
}

test('public-card.json is version 4 (§15 r4): 112 cases and no fragment', () => {
  assert.equal((vectors as { version: number }).version, 4);
  assert.equal(cases.length, 112);
  assert.equal(cases.filter((c) => c.kind === 'fragment').length, 0);
  assert.ok(!cases.some((c) => c.kind === 'signature' && c.tag === 'chipCard'));
});
kind('reader', 43, reader, readerExpected);

test('the §15.3 r3 cases are there and card_version_2 is gone', () => {
  const names = new Set(cases.map((c) => c.name));
  const r3 = ['card_lost_message', 'card_version_3', 'card_message_in_v1', 'card_v2_without_message', 'card_v2_without_lost', 'card_message_empty', 'card_message_201', 'card_message_line_break'];
  for (const n of [...r3, 'reader_card_with_message', 'reader_card_version_3', 'reader_card_v2_without_message']) assert.ok(names.has(n), n);
  assert.ok(!names.has('card_version_2') && !names.has('reader_card_version_2'));
});
