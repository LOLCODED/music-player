import { useCallback, useEffect, useReducer, useRef } from "react";
import { useSettings } from "../contexts/SettingsContext";
import type { StreamQuality } from "../types/settings";
import { preferredSource, type PlaybackSourceKind } from "../utils/playbackSource";
import { useStreamingQuality } from "./useStreamingQuality";

export interface DownloadedCopy {
  url: string;
  quality: StreamQuality;
}

export type DownloadedCopyLookup = (songId: string) => DownloadedCopy | undefined;

/**
 * Decides, per song, whether a downloaded copy or the server plays it:
 * the user's pick for that song, else the rule in settings. Offline, the
 * download always plays. Remembers what each song was last handed out as,
 * so the player can show where the current song really comes from.
 */
export function usePlaybackSource(copyOf: DownloadedCopyLookup, serverReachable: boolean) {
  const { playbackSource: rule } = useSettings();
  const streaming = useStreamingQuality();
  // Read through a ref so a settings or network change applies from the next
  // song instead of reloading the one that is playing.
  const live = useRef({ rule, streaming, serverReachable });
  useEffect(() => {
    live.current = { rule, streaming, serverReachable };
  });
  const picks = useRef(new Map<string, PlaybackSourceKind>());
  const issued = useRef(new Map<string, PlaybackSourceKind>());
  const [issuedVersion, noteIssued] = useReducer((n: number) => n + 1, 0);

  const downloadedUrl = useCallback(
    (songId: string) => {
      const copy = copyOf(songId);
      const { rule, streaming, serverReachable } = live.current;
      const kind: PlaybackSourceKind = !copy
        ? "server"
        : !serverReachable
          ? "device"
          : picks.current.get(songId) ?? preferredSource(rule, copy.quality, streaming);
      if (issued.current.get(songId) !== kind) {
        issued.current.set(songId, kind);
        noteIssued();
      }
      return kind === "device" ? copy?.url : undefined;
    },
    [copyOf]
  );

  const sourceOf = useCallback(
    (songId: string): PlaybackSourceKind | undefined => issued.current.get(songId),
    // issuedVersion makes a new sourceOf whenever a song's source changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [issuedVersion]
  );

  const pickSource = useCallback((songId: string, kind: PlaybackSourceKind) => {
    picks.current.set(songId, kind);
  }, []);

  return { downloadedUrl, sourceOf, pickSource };
}
