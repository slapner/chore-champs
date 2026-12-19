const enc = new TextEncoder();

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** Random URL-safe id (16 chars, 96 bits). */
export const newId = () => b64url(randomBytes(12));

/** Random secret token (43 chars, 256 bits). */
export const newToken = () => b64url(randomBytes(32));

export async function sha256(s: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));
}

/**
 * A 4-digit PIN has only 10^4 values, so no iteration count meaningfully slows an
 * offline attack on a stolen DB; the real defence is the online login rate limit.
 * Keep the cost low enough (~3 ms) to stay well inside the Workers Free 10 ms CPU limit.
 * Stored per row (family.pin_iter), so it can change without a migration.
 */
export const PIN_ITERATIONS = 20_000;

export async function pbkdf2(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return b64url(new Uint8Array(bits));
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Pairing codes: 6 chars from an alphabet without 0/O/1/I/L. */
export const PAIR_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function newPairCode(): string {
  const n = PAIR_ALPHABET.length; // 31
  const limit = 256 - (256 % n); // rejection sampling → uniform
  let out = "";
  while (out.length < 6) {
    for (const b of randomBytes(16)) {
      if (b < limit && out.length < 6) out += PAIR_ALPHABET[b % n];
    }
  }
  return out;
}

/** "k7q-2mx" / "K7Q2MX" / " k7q 2mx " → "K7Q2MX" (or null if it can't be a code). */
export function normalizePairCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, "");
  if (s.length !== 6) return null;
  for (const ch of s) if (!PAIR_ALPHABET.includes(ch)) return null;
  return s;
}
