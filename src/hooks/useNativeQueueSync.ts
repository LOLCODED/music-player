import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import type { SubsonicAlbum, SubsonicSong } from "../types/subsonic";
import type { RepeatMode } from "../types/player";
import type { PlaybackSnapshot } from "../utils/playbackSnapshot";
import { NativePlayer, type NativePlayerState, type NativeTrack } from "../services/NativePlayerPlugin";

interface QueueMeta {
  album: SubsonicAlbum | null;
  sourcePath: string | null;
  shuffle: boolean;
}

export interface NativeQueueSyncOptions {
  enabled: boolean;
  playlist: SubsonicSong[];
  currentIndex: number;
  isPlaying: boolean;
  repeatMode: RepeatMode;
  meta: QueueMeta;
  playbackOrder: () => number[];
  buildTrack: (song: SubsonicSong) => NativeTrack;
  onAdopt: (snapshot: PlaybackSnapshot, order: number[], playing: boolean) => void;
  onTrackChanged: (index: number) => void;
  onPlayingChanged: (playing: boolean) => void;
}

// What the native player was last told, or last reported.
interface Mirror {
  playlist: SubsonicSong[] | null;
  index: number;
  playing: boolean;
  orderKey: string;
  repeatMode: RepeatMode;
}

export function snapshotFromNative(state: NativePlayerState): PlaybackSnapshot | null {
  try {
    const songs = state.tracks.map((track) => JSON.parse(track.payload) as SubsonicSong);
    const meta: QueueMeta = JSON.parse(state.meta ?? "{}");
    const index = state.order[state.position];
    if (!songs[index]) return null;
    return {
      songs,
      index,
      album: meta.album ?? null,
      sourcePath: meta.sourcePath ?? null,
      shuffle: !!meta.shuffle,
      repeatMode: state.repeatMode,
      progress: state.duration > 0 ? Math.min((state.time / state.duration) * 100, 100) : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Mirrors the player context into the native player, and the native player's
 * own track changes (end of song, lock screen, AirPods) back into the context.
 */
export function useNativeQueueSync(options: NativeQueueSyncOptions) {
  const { enabled, playlist, currentIndex, isPlaying, repeatMode, meta } = options;
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });
  const mirror = useRef<Mirror>({ playlist: null, index: -1, playing: false, orderKey: "", repeatMode: "off" });
  const [ready, setReady] = useState(false);

  useNativeEvents(enabled, mirror, optionsRef, setReady);

  const order = ready ? options.playbackOrder() : [];
  const orderKey = order.join(",");
  const metaJson = JSON.stringify(meta);

  // A new queue replaces whatever the native player holds; an empty one stops it.
  useEffect(() => {
    if (!ready || playlist === mirror.current.playlist) return;
    if (!playlist.length || currentIndex < 0) {
      if (mirror.current.playlist?.length) void NativePlayer.stop().catch(() => {});
      mirror.current = { ...mirror.current, playlist, index: -1, playing: false };
      return;
    }
    const { buildTrack, playbackOrder } = optionsRef.current;
    const queueOrder = playbackOrder();
    mirror.current = { playlist, index: currentIndex, playing: isPlaying, orderKey: queueOrder.join(","), repeatMode };
    void NativePlayer.setQueue({
      tracks: playlist.map(buildTrack),
      order: queueOrder,
      position: queueOrder.indexOf(currentIndex),
      repeatMode,
      meta: metaJson,
      playing: isPlaying,
    }).catch(() => {});
  }, [ready, playlist, currentIndex, isPlaying, repeatMode, metaJson]);

  // Shuffle toggled: same song keeps playing, the upcoming order changes.
  // Runs before the index sync so a skip lands in the new order.
  useEffect(() => {
    if (!ready || playlist !== mirror.current.playlist || orderKey === mirror.current.orderKey) return;
    mirror.current.orderKey = orderKey;
    void NativePlayer.updateOrder({ order, position: order.indexOf(currentIndex), meta: metaJson }).catch(() => {});
    // order is derived from orderKey; currentIndex is synced by the next effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, playlist, orderKey, metaJson]);

  useEffect(() => {
    if (!ready || playlist !== mirror.current.playlist || currentIndex === mirror.current.index) return;
    mirror.current.index = currentIndex;
    mirror.current.playing = true;
    const position = optionsRef.current.playbackOrder().indexOf(currentIndex);
    void NativePlayer.skipTo({ position }).catch(() => {});
  }, [ready, playlist, currentIndex]);

  useEffect(() => {
    if (!ready || playlist !== mirror.current.playlist || isPlaying === mirror.current.playing) return;
    mirror.current.playing = isPlaying;
    void (isPlaying ? NativePlayer.play() : NativePlayer.pause()).catch(() => {});
  }, [ready, playlist, isPlaying]);

  useEffect(() => {
    if (!ready || playlist !== mirror.current.playlist || repeatMode === mirror.current.repeatMode) return;
    mirror.current.repeatMode = repeatMode;
    void NativePlayer.setRepeatMode({ mode: repeatMode }).catch(() => {});
  }, [ready, playlist, repeatMode]);

  // Rebuilds the queue's tracks (e.g. a song switched between download and
  // server) and carries on from the same moment.
  return useCallback(async () => {
    if (!ready || !mirror.current.playlist?.length) return;
    const { playlist, currentIndex, repeatMode, meta, buildTrack, playbackOrder } = optionsRef.current;
    const { time, playing } = await NativePlayer.getState();
    const queueOrder = playbackOrder();
    mirror.current.playing = playing;
    await NativePlayer.setQueue({
      tracks: playlist.map(buildTrack),
      order: queueOrder,
      position: queueOrder.indexOf(currentIndex),
      repeatMode,
      meta: JSON.stringify(meta),
      playing,
      startTime: time,
    });
  }, [ready]);
}

function useNativeEvents(
  enabled: boolean,
  mirror: MutableRefObject<Mirror>,
  optionsRef: MutableRefObject<NativeQueueSyncOptions>,
  setReady: (ready: boolean) => void
) {
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const handles = [
      NativePlayer.addListener("trackChanged", ({ position }) => {
        const index = optionsRef.current.playbackOrder()[position];
        if (index === undefined || index === mirror.current.index) return;
        mirror.current.index = index;
        optionsRef.current.onTrackChanged(index);
      }),
      NativePlayer.addListener("playbackState", ({ playing }) => {
        if (playing === mirror.current.playing) return;
        mirror.current.playing = playing;
        optionsRef.current.onPlayingChanged(playing);
      }),
    ];
    NativePlayer.getState()
      .then((state) => {
        if (!active) return;
        const snapshot = state.tracks.length ? snapshotFromNative(state) : null;
        if (snapshot) {
          mirror.current = {
            playlist: snapshot.songs,
            index: snapshot.index,
            playing: state.playing,
            orderKey: state.order.join(","),
            repeatMode: state.repeatMode,
          };
          optionsRef.current.onAdopt(snapshot, state.order, state.playing);
        }
      })
      .catch(() => {})
      .finally(() => active && setReady(true));
    return () => {
      active = false;
      handles.forEach((handle) => void handle.then((h) => h.remove()).catch(() => {}));
    };
  }, [enabled, mirror, optionsRef, setReady]);
}
