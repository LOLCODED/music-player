import { verify } from "node:crypto";
import { isVersion } from "./versions.mjs";

const MANIFEST_TIMEOUT_MS = 10_000;
const BUNDLE_TIMEOUT_MS = 120_000;
const MAX_BUNDLE_BYTES = 100 * 1024 * 1024;

export function parseRelease(value) {
  const { version, bundle, signature, container, notes } = value ?? {};
  const valid =
    isVersion(version) && /^[\w.-]+\.zip$/.test(bundle) && typeof signature === "string" && Number.isInteger(container);
  if (!valid) throw new Error("The release information is not usable.");
  return { version, bundle, signature, container, notes: Array.isArray(notes) ? notes.map(String) : [] };
}

async function get(url, timeoutMs) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

export async function fetchRelease(feedUrl) {
  const response = await get(`${feedUrl}/cascade-update.json`, MANIFEST_TIMEOUT_MS);
  return parseRelease(await response.json());
}

export async function downloadBundle(feedUrl, release, publicKey) {
  const response = await get(`${feedUrl}/${release.bundle}`, BUNDLE_TIMEOUT_MS);
  if (Number(response.headers.get("content-length")) > MAX_BUNDLE_BYTES) throw new Error("The download is too large.");
  const bundle = Buffer.from(await response.arrayBuffer());
  if (!verify("RSA-SHA256", bundle, publicKey, Buffer.from(release.signature, "base64"))) {
    throw new Error("The download is not a genuine Cascade release.");
  }
  return bundle;
}
