import { downloadBundle, fetchRelease } from "./feed.mjs";
import { isNewer } from "./versions.mjs";

const CHECK_EVERY_MS = 30 * 60_000;
const FORCED_CHECK_EVERY_MS = 15_000;

export function createUpdater({ store, feedUrl, publicKey, containerPart, servedVersion }) {
  let latest = null;
  let checkedAt = 0;
  let checkError = null;
  let busy = false;

  async function check(force = false) {
    if (Date.now() - checkedAt < (force ? FORCED_CHECK_EVERY_MS : CHECK_EVERY_MS)) return;
    checkedAt = Date.now();
    try {
      latest = await fetchRelease(feedUrl);
      checkError = null;
    } catch (error) {
      checkError = error.message;
    }
  }

  async function status() {
    const installed = await store.describe();
    const available = latest && isNewer(latest.version, installed.current) ? latest : null;
    return {
      ...installed,
      latest: available && { version: available.version, notes: available.notes },
      needsImage: !!available && available.container > containerPart,
      checkFailed: !!checkError,
    };
  }

  async function exclusively(action) {
    if (busy) throw new Error("Another update is already running.");
    busy = true;
    try {
      return await action();
    } finally {
      busy = false;
    }
  }

  const update = () =>
    exclusively(async () => {
      await check(true);
      const { latest: available, needsImage } = await status();
      if (!available) throw new Error("There is no newer version.");
      if (needsImage) throw new Error("This version needs a new container image.");
      const release = latest;
      await store.unpack(release.version, await downloadBundle(feedUrl, release, publicKey));
      await store.activate(release.version);
      if ((await servedVersion().catch(() => null)) === release.version) return;
      await store.goBack();
      throw new Error("The new version could not be served, so the earlier one is back.");
    });

  const goBack = () => exclusively(() => store.goBack());

  return { check, status, update, goBack };
}
