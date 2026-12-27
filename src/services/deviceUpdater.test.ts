import { App } from "@capacitor/app";
import { LiveUpdate } from "@capawesome/capacitor-live-update";
import type { DeviceUpdate } from "../types/updates";
import { checkDevice, confirmStart } from "./deviceUpdater";

const APP = __APP_VERSION__;
const plugin = { current: null as string | null, next: null as string | null, bundles: [] as string[] };

vi.mock("@capacitor/app", () => ({ App: { getInfo: vi.fn() } }));
vi.mock("@capawesome/capacitor-live-update", () => ({
  LiveUpdate: {
    ready: vi.fn(async () => ({})),
    reload: vi.fn(async () => {}),
    getCurrentBundle: async () => ({ bundleId: plugin.current }),
    getNextBundle: async () => ({ bundleId: plugin.next }),
    getDownloadedBundles: async () => ({ bundleIds: plugin.bundles }),
    setNextBundle: vi.fn(async ({ bundleId }: { bundleId: string }) => void (plugin.next = bundleId)),
    deleteBundle: vi.fn(async ({ bundleId }: { bundleId: string }) => void (plugin.bundles = plugin.bundles.filter((id) => id !== bundleId))),
    downloadBundle: vi.fn(async ({ bundleId }: { bundleId: string }) => void (plugin.bundles = [...plugin.bundles, bundleId])),
  },
}));

const record = (value?: object) => {
  if (value) localStorage.setItem("deviceUpdates", JSON.stringify(value));
  return JSON.parse(localStorage.getItem("deviceUpdates") ?? "null");
};
const publish = (release: object) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ version: "9.1.0", bundle: "b.zip", signature: "s", ios: __IOS_PART__, notes: [], ...release }))));
const check = async (retry = false) => {
  const seen: DeviceUpdate[] = [];
  await checkDevice((update) => seen.push(update), retry);
  return seen.map(({ status }) => status);
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  Object.assign(plugin, { current: null, next: null, bundles: [] });
  vi.mocked(App.getInfo).mockResolvedValue({ name: "", id: "", version: APP, build: String(__IOS_PART__) });
});

test("downloads a newer version with its signature and queues it", async () => {
  publish({});
  expect(await check()).toEqual(["downloading", "ready"]);
  expect(LiveUpdate.downloadBundle).toHaveBeenCalledWith(expect.objectContaining({ bundleId: "9.1.0", signature: "s" }));
  expect(plugin.next).toBe("9.1.0");
});

test("never downloads a version that needs a newer iOS app", async () => {
  publish({ ios: __IOS_PART__ + 1 });
  expect(await check()).toEqual(["needsMac"]);
  expect(LiveUpdate.downloadBundle).not.toHaveBeenCalled();
});

test("does not report a good start on an older iOS app", async () => {
  vi.mocked(App.getInfo).mockResolvedValue({ name: "", id: "", version: APP, build: String(__IOS_PART__ - 1) });
  expect(await confirmStart()).toBe(false);
  expect(LiveUpdate.ready).not.toHaveBeenCalled();
});

test("remembers a version that started and removes older downloads", async () => {
  Object.assign(plugin, { current: "9.1.0", next: "9.1.0", bundles: ["9.0.0", "9.1.0"] });
  record({ good: "9.0.0", trying: "9.1.0", failed: null });
  expect(await confirmStart()).toBe(true);
  expect(record()).toEqual({ good: "9.1.0", trying: null, failed: null });
  expect(plugin.bundles).toEqual(["9.1.0"]);
});

test("after a failed version, moves on to the last one that worked and skips the bad one", async () => {
  Object.assign(plugin, { bundles: ["9.0.0", "9.1.0"] });
  record({ good: "9.0.0", trying: "9.1.0", failed: null });
  expect(await confirmStart()).toBe(false);
  expect(plugin.next).toBe("9.0.0");
  expect(LiveUpdate.reload).toHaveBeenCalled();

  plugin.current = "9.0.0";
  expect(await confirmStart()).toBe(true);
  publish({});
  expect(record().failed).toBe("9.1.0");
  expect(await check()).toEqual(["wentBack"]);
  expect(await check(true)).toEqual(["downloading", "ready"]);
});

test("a version still waiting for its switch is not taken for a failed one", async () => {
  Object.assign(plugin, { next: "9.1.0", bundles: ["9.1.0"] });
  record({ good: null, trying: "9.1.0", failed: null });
  expect(await confirmStart()).toBe(true);
  expect(record()).toMatchObject({ trying: "9.1.0", failed: null });
  expect(plugin.bundles).toEqual(["9.1.0"]);
});
