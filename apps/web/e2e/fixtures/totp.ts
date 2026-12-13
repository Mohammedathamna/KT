import { createHmac } from "node:crypto";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** The current 6-digit TOTP code (RFC 6238, SHA-1, 30 seconds) for a base32 secret. */
export function totpCode(base32Secret: string, now = Date.now()): string {
  const bits = [...base32Secret.replace(/=+$/, "").toUpperCase()]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(bits.match(/.{8}/g)?.map((byte) => parseInt(byte, 2)) ?? []);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  const offset = (hash.at(-1) ?? 0) & 0x0f;
  return String(hash.readUInt32BE(offset) % 2 ** 31 % 1_000_000).padStart(6, "0");
}
