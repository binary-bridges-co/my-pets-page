// The tag link (Spec §15.2 r4): `https://<domain>/p/<id>`, with no fragment. The page reads the id from
// the path only; a fragment on the URL (a tag written before r4, a pasted link) is never read. Also the
// link id of a tag key and the signed message of §15.4, which the reader checks records against.
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LINK_ID = /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){4}$/;

/** The link id of a tag public key (§15.2): the first 100 bits of SHA-256, Crockford base32. */
export async function linkIdOf(key: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(key)));
  let out = '';
  for (let i = 0; i < 20; i++) {
    let v = 0;
    for (let bit = i * 5; bit < i * 5 + 5; bit++) v = (v << 1) | (((digest[bit >> 3] as number) >> (7 - (bit & 7))) & 1);
    if (i > 0 && i % 4 === 0) out += '-';
    out += CROCKFORD[v];
  }
  return out;
}

/** The path's link id in upper case, or undefined when it isn't one (§15.2). */
export function pathLinkId(pathname: string): string | undefined {
  const m = /^\/p\/([^/]+)$/.exec(pathname);
  if (!m) return undefined;
  let raw: string;
  try {
    raw = decodeURIComponent(m[1] as string); // as the server reads the path
  } catch {
    return undefined;
  }
  const id = raw.replace(/[a-z]/g, (c) => c.toUpperCase());
  return LINK_ID.test(id) ? id : undefined;
}

/** UTF-8(tag) ‖ 0x00 ‖ the exact bytes (§15.4). */
export function signedMessage(tag: string, bytes: Uint8Array): Uint8Array {
  const prefix = new TextEncoder().encode(tag);
  const out = new Uint8Array(prefix.length + 1 + bytes.length);
  out.set(prefix);
  out.set(bytes, prefix.length + 1);
  return out;
}
