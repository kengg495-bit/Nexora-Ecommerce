// Page tokens are stored encrypted (AES-256-GCM). The key is TOKEN_ENCRYPTION_KEY: 64 hex characters.
// Format: "v1.<iv>.<tag>.<ciphertext>", each part base64url. Pure functions; the key is passed in.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function keyBytes(hex: string) {
  if (!/^[0-9a-fA-F]{64}$/.test(hex ?? "")) throw new Error("TOKEN_ENCRYPTION_KEY must be 64 hex characters");
  return Buffer.from(hex, "hex");
}

export function encryptToken(token: string, keyHex: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyBytes(keyHex), iv);
  const data = Buffer.concat([c.update(token, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decryptToken(cipher: string, keyHex: string) {
  const [v, iv, tag, data] = String(cipher ?? "").split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("not an encrypted token");
  const d = createDecipheriv("aes-256-gcm", keyBytes(keyHex), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
}
