import { App } from "@capacitor/app";
import { LiveUpdate } from "@capawesome/capacitor-live-update";
import type { AppRelease, DeviceUpdate } from "../types/updates";
import { APP_VERSION, isNewer } from "../utils/version";
import { bundleUrl, fetchAppRelease } from "./updateFeed";

const STORAGE_KEY = "deviceUpdates";

interface UpdateRecord {
  // The last downloaded version that started.
  good: string | null;
  trying: string | null;
  failed: string | null;
}

const EMPTY: UpdateRecord = { good: null, trying: null, failed: null };

function readRecord(): UpdateRecord {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") };
  } catch {
    return EMPTY;
  }
}

function writeRecord(record: UpdateRecord): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
}

async function iosPart(): Promise<number> {
  return Number((await App.getInfo()).build);
}

async function selectBundle(version: string): Promise<void> {
  writeRecord({ ...readRecord(), trying: version });
  await LiveUpdate.setNextBundle({ bundleId: version });
}

async function removeUnusedBundles(keep: (string | null)[]): Promise<void> {
  const { bundleIds } = await LiveUpdate.getDownloadedBundles();
  for (const bundleId of bundleIds) {
    if (!keep.includes(bundleId)) await LiveUpdate.deleteBundle({ bundleId });
  }
}

export function settleRecord(record: UpdateRecord, current: string | null, next: string | null): UpdateRecord {
  const { trying } = record;
  if (current && current === trying) {
    return { good: current, trying: null, failed: record.failed === current ? null : record.failed };
  }
  const stillWaiting = trying !== null && trying === next;
  if (!trying || stillWaiting) return record;
  return {
    good: record.good === trying ? null : record.good,
    trying: null,
    failed: isNewer(trying, APP_VERSION) ? trying : record.failed,
  };
}

/**
 * Tells the plugin this version works, or leaves it unsaid so the plugin goes
 * back. It goes back to the version built into the app; from there this moves
 * on to the last download that did work. Resolves false while doing so.
 */
export async function confirmStart(): Promise<boolean> {
  if ((await iosPart()) < __IOS_PART__) return false;
  await LiveUpdate.ready();
  const [{ bundleId: current }, { bundleId: next }] = await Promise.all([
    LiveUpdate.getCurrentBundle(),
    LiveUpdate.getNextBundle(),
  ]);
  const record = settleRecord(readRecord(), current, next);
  writeRecord(record);
  const { bundleIds } = await LiveUpdate.getDownloadedBundles();
  if (!current && !record.trying && record.good && bundleIds.includes(record.good) && isNewer(record.good, APP_VERSION)) {
    await selectBundle(record.good);
    await LiveUpdate.reload();
    return false;
  }
  await removeUnusedBundles([current, next, record.good, record.trying]);
  return true;
}

async function download(release: AppRelease): Promise<void> {
  const { bundleIds } = await LiveUpdate.getDownloadedBundles();
  if (!bundleIds.includes(release.version)) {
    await LiveUpdate.downloadBundle({
      artifactType: "zip",
      bundleId: release.version,
      url: bundleUrl(release),
      signature: release.signature,
    });
  }
  await selectBundle(release.version);
}

export async function checkDevice(onChange: (update: DeviceUpdate) => void, retry = false): Promise<void> {
  try {
    const release = await fetchAppRelease();
    if (!isNewer(release.version, APP_VERSION)) return onChange({ status: "current" });
    if (release.ios > (await iosPart())) return onChange({ status: "needsMac", release });
    if (release.version === readRecord().failed && !retry) return onChange({ status: "wentBack", release });
    onChange({ status: "downloading", release });
    await download(release);
    onChange({ status: "ready", release });
  } catch (error) {
    console.error("Update check failed", error);
    onChange({ status: "unreachable" });
  }
}

export const switchVersion = (): Promise<void> => LiveUpdate.reload();
