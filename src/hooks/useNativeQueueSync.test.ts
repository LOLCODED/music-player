import { act, renderHook, waitFor } from "@testing-library/react";
import { useNativeQueueSync, type NativeQueueSyncOptions } from "./useNativeQueueSync";
import type { SubsonicSong } from "../types/subsonic";

const listeners = new Map<string, (data: never) => void>();
const native = vi.hoisted(() => ({
  state: { tracks: [] as unknown[], order: [] as number[], position: 0, time: 0, duration: 0, playing: false, repeatMode: "off" },
  setQueue: vi.fn(),
  updateOrder: vi.fn(),
  setRepeatMode: vi.fn(),
  skipTo: vi.fn(),
  play: vi.fn(),
  pause: vi.fn(),
  stop: vi.fn(),
}));

vi.mock("../services/NativePlayerPlugin", () => ({
  NativePlayer: {
    ...Object.fromEntries(
      ["setQueue", "updateOrder", "setRepeatMode", "skipTo", "play", "pause", "stop"].map((name) => [
        name,
        (...args: unknown[]) => {
          (native as unknown as Record<string, (...a: unknown[]) => void>)[name](...args);
          return Promise.resolve();
        },
      ])
    ),
    getState: () => Promise.resolve(native.state),
    addListener: (event: string, handler: (data: never) => void) => {
      listeners.set(event, handler);
      return Promise.resolve({ remove: () => Promise.resolve() });
    },
  },
}));

const songs = ["a", "b", "c"].map((id) => ({ id, title: id.toUpperCase(), duration: 100 }) as SubsonicSong);

function baseOptions(overrides: Partial<NativeQueueSyncOptions> = {}): NativeQueueSyncOptions {
  return {
    enabled: true,
    playlist: songs,
    currentIndex: 0,
    isPlaying: true,
    repeatMode: "off",
    meta: { album: null, sourcePath: "/album/x", shuffle: false },
    playbackOrder: () => [0, 1, 2],
    buildTrack: (song) => ({ id: song.id, url: `u:${song.id}`, title: song.title, artist: "", payload: JSON.stringify(song) }),
    onAdopt: vi.fn(),
    onTrackChanged: vi.fn(),
    onPlayingChanged: vi.fn(),
    ...overrides,
  };
}

async function renderSync(initial: NativeQueueSyncOptions) {
  const hook = renderHook((options: NativeQueueSyncOptions) => useNativeQueueSync(options), { initialProps: initial });
  await act(async () => {});
  return hook;
}

describe("useNativeQueueSync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listeners.clear();
    native.state = { tracks: [], order: [], position: 0, time: 0, duration: 0, playing: false, repeatMode: "off" };
  });

  it("hands a new queue to the native player", async () => {
    await renderSync(baseOptions({ currentIndex: 1 }));
    expect(native.setQueue).toHaveBeenCalledTimes(1);
    expect(native.setQueue.mock.calls[0][0]).toMatchObject({
      order: [0, 1, 2],
      position: 1,
      playing: true,
      tracks: [{ id: "a", url: "u:a" }, { id: "b" }, { id: "c" }],
    });
  });

  it("reloads the queue with fresh track URLs from the moment it's at", async () => {
    let url = (id: string) => `server:${id}`;
    const options = baseOptions({
      currentIndex: 1,
      buildTrack: (song) => ({ id: song.id, url: url(song.id), title: song.title, artist: "", payload: "{}" }),
    });
    const hook = await renderSync(options);
    native.state = { ...native.state, time: 42.5, playing: false };
    url = (id: string) => `file:${id}`;
    await act(() => hook.result.current());

    expect(native.setQueue).toHaveBeenCalledTimes(2);
    expect(native.setQueue.mock.calls[1][0]).toMatchObject({
      position: 1,
      startTime: 42.5,
      playing: false,
      tracks: [{ url: "file:a" }, { url: "file:b" }, { url: "file:c" }],
    });
  });

  it("skips, pauses and changes repeat without resending the queue", async () => {
    const options = baseOptions();
    const hook = await renderSync(options);
    hook.rerender({ ...options, currentIndex: 2 });
    hook.rerender({ ...options, currentIndex: 2, isPlaying: false });
    hook.rerender({ ...options, currentIndex: 2, isPlaying: false, repeatMode: "all" });

    expect(native.setQueue).toHaveBeenCalledTimes(1);
    expect(native.skipTo).toHaveBeenCalledWith({ position: 2 });
    expect(native.pause).toHaveBeenCalled();
    expect(native.setRepeatMode).toHaveBeenCalledWith({ mode: "all" });
  });

  it("sends a new order when shuffle changes it", async () => {
    const options = baseOptions({ currentIndex: 1 });
    const hook = await renderSync(options);
    hook.rerender({ ...options, playbackOrder: () => [1, 2, 0], meta: { ...options.meta, shuffle: true } });
    expect(native.updateOrder).toHaveBeenCalledWith(expect.objectContaining({ order: [1, 2, 0], position: 0 }));
  });

  it("follows track changes made natively without echoing them back", async () => {
    const options = baseOptions();
    const hook = await renderSync(options);
    act(() => listeners.get("trackChanged")?.({ position: 1 } as never));
    expect(options.onTrackChanged).toHaveBeenCalledWith(1);

    hook.rerender({ ...options, currentIndex: 1 });
    expect(native.skipTo).not.toHaveBeenCalled();
  });

  it("stops the native player when the queue is cleared", async () => {
    const options = baseOptions();
    const hook = await renderSync(options);
    hook.rerender({ ...options, playlist: [], currentIndex: -1, isPlaying: false });
    expect(native.stop).toHaveBeenCalled();
  });

  it("adopts the queue the native player restored at launch", async () => {
    native.state = {
      tracks: songs.map((song) => ({ id: song.id, payload: JSON.stringify(song) })),
      order: [2, 0, 1],
      position: 1,
      time: 25,
      duration: 100,
      playing: true,
      repeatMode: "all",
      meta: JSON.stringify({ album: null, sourcePath: "/playlist/p", shuffle: true }),
    } as typeof native.state;
    // Like the player context, adopting makes the restored queue the hook's input.
    const view: { hook?: { rerender: (options: NativeQueueSyncOptions) => void } } = {};
    const initial = baseOptions({ playlist: [], currentIndex: -1, isPlaying: false });
    const onAdopt = vi.fn((restored: { songs: SubsonicSong[]; index: number }, _order: number[], isPlaying: boolean) =>
      view.hook?.rerender({ ...initial, onAdopt, playlist: restored.songs, currentIndex: restored.index, isPlaying })
    );
    view.hook = renderHook((options: NativeQueueSyncOptions) => useNativeQueueSync(options), {
      initialProps: { ...initial, onAdopt } as NativeQueueSyncOptions,
    });
    await act(async () => {});

    await waitFor(() => expect(onAdopt).toHaveBeenCalled());
    const [snapshot, order, playing] = onAdopt.mock.calls[0];
    expect(snapshot).toMatchObject({ index: 0, progress: 25, shuffle: true, repeatMode: "all", sourcePath: "/playlist/p" });
    expect(snapshot.songs.map((s: SubsonicSong) => s.id)).toEqual(["a", "b", "c"]);
    expect(order).toEqual([2, 0, 1]);
    expect(playing).toBe(true);
    expect(native.setQueue).not.toHaveBeenCalled();
    expect(native.stop).not.toHaveBeenCalled();
    expect(native.skipTo).not.toHaveBeenCalled();
  });
});
