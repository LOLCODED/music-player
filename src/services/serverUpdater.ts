import type { SubsonicConfig } from "../config/subsonic";
import type { ServerUpdater } from "../types/updates";
import { isVersion } from "../utils/version";
import { getServerBase } from "./SubsonicBase";

const STATUS_TIMEOUT_MS = 20000;
const UPDATE_TIMEOUT_MS = 150000;

function credentialHeaders({ username, token, salt }: SubsonicConfig): Record<string, string> {
  if (!token || !salt) return {};
  return { "X-Subsonic-User": encodeURIComponent(username), "X-Subsonic-Token": token, "X-Subsonic-Salt": salt };
}

// The web build is updated where it is served from; the iOS app asks the server it is signed in to.
export const updaterBase = (config: SubsonicConfig, isNative: boolean): string =>
  isNative ? getServerBase(config.serverUrl) : window.location.origin;

async function call(base: string, path: string, config: SubsonicConfig, init: RequestInit, timeoutMs: number) {
  const response = await fetch(`${base}/updater/${path}`, {
    ...init,
    headers: credentialHeaders(config),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { ok: response.ok, body: (await response.json()) as Partial<ServerUpdater> & { error?: string } };
}

export async function fetchServerUpdater(base: string, config: SubsonicConfig, refresh = false): Promise<ServerUpdater | null> {
  try {
    const { ok, body } = await call(base, refresh ? "status?refresh=1" : "status", config, {}, STATUS_TIMEOUT_MS);
    return ok && isVersion(body.current) ? (body as ServerUpdater) : null;
  } catch {
    return null;
  }
}

export async function updateServer(base: string, config: SubsonicConfig): Promise<ServerUpdater> {
  const { ok, body } = await call(base, "update", config, { method: "POST" }, UPDATE_TIMEOUT_MS);
  if (!ok) throw new Error(body.error ?? "The server could not be updated.");
  return body as ServerUpdater;
}
