import type { AppRelease, Release } from "../types/updates";
import { isVersion } from "../utils/version";

const TIMEOUT_MS = 10000;

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

export const bundleUrl = (release: AppRelease): string => `${__UPDATE_FEED__}/${release.bundle}`;

export async function fetchAppRelease(): Promise<AppRelease> {
  const release = await getJson<AppRelease>(`${__UPDATE_FEED__}/cascade-update.json`);
  if (!isVersion(release.version) || !release.bundle || !release.signature || !Number.isInteger(release.ios)) {
    throw new Error("The release information is not usable");
  }
  return { ...release, notes: release.notes ?? [] };
}

// Release files can't be read from a browser (no CORS), GitHub's API can.
export async function fetchPublishedRelease(): Promise<Release> {
  const { tag_name, body } = await getJson<{ tag_name: string; body: string | null }>(
    `https://api.github.com/repos/${__UPDATE_REPO__}/releases/latest`
  );
  const notes = [...(body ?? "").matchAll(/^\s*[-*]\s+(.+)$/gm)].map(([, note]) => note.replace(/[*`]/g, "").trim());
  return { version: tag_name.replace(/^v/, ""), notes };
}

export async function fetchServedVersion(): Promise<string | null> {
  const { version } = await getJson<{ version?: string }>("/version.json");
  return isVersion(version) ? version : null;
}
