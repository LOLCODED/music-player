import { useCallback, useEffect, useRef, useState } from "react";
import { NativePlayer } from "../services/NativePlayerPlugin";
import { formatTrackDuration } from "../utils/duration";
import type { Song } from "../types/player";
import { useVolumeControl } from "./useVolumeControl";
import { useProgressDrag } from "./useProgressDrag";
import { displayProgressFor, useProgressReporter } from "./useProgressReporter";
import type { useAudioPlayer } from "./useAudioPlayer";

interface UseNativeAudioPlayerProps {
  currentSong: Song | null;
  onSeek: (progress: number) => void;
}

/**
 * The player UI's view of the native iOS player: same shape as useAudioPlayer,
 * but time, duration and buffering come from native events.
 */
export function useNativeAudioPlayer({
  currentSong,
  onSeek,
}: UseNativeAudioPlayerProps): ReturnType<typeof useAudioPlayer> {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const { report: reportProgress, reset: resetReportedProgress } = useProgressReporter(onSeek);
  const volumeControl = useVolumeControl();
  const { volume, isMuted } = volumeControl;

  const handleSeek = useCallback(
    (newProgress: number) => {
      if (!duration || !currentSong) return;
      const targetTime = (newProgress / 100) * duration;
      void NativePlayer.seek({ time: targetTime }).catch(() => {});
      setCurrentTime(targetTime);
      resetReportedProgress(newProgress);
      onSeek(newProgress);
    },
    [duration, currentSong, onSeek, resetReportedProgress]
  );

  const { isDragging, dragProgress, handleProgressPointerDown } = useProgressDrag(duration, handleSeek);
  const isDraggingRef = useRef(isDragging);
  useEffect(() => {
    isDraggingRef.current = isDragging;
  }, [isDragging]);

  useEffect(() => {
    setCurrentTime(0);
    setDuration(currentSong?.duration ?? 0);
    resetReportedProgress();
  }, [currentSong, resetReportedProgress]);

  useEffect(() => {
    const handles = [
      NativePlayer.addListener("progress", ({ time, duration: total }) => {
        if (isDraggingRef.current) return;
        setCurrentTime((prev) => (Math.floor(prev) === Math.floor(time) ? prev : time));
        if (total > 0) setDuration(total);
        reportProgress(time, total);
      }),
      NativePlayer.addListener("playbackState", ({ buffering }) => setIsLoading(buffering)),
    ];
    return () => handles.forEach((handle) => void handle.then((h) => h.remove()).catch(() => {}));
  }, [reportProgress]);

  useEffect(() => {
    void NativePlayer.setVolume({ volume: isMuted ? 0 : volume }).catch(() => {});
  }, [volume, isMuted]);

  return {
    audioRef,
    duration,
    currentTime,
    isLoading,
    volume,
    isMuted,
    isDragging,
    isVolumeDragging: volumeControl.isDragging,
    dragProgress,
    displayProgress: displayProgressFor(isDragging, dragProgress, currentTime, duration),
    toggleMute: volumeControl.toggleMute,
    handleProgressPointerDown,
    handleVolumePointerDown: volumeControl.handleVolumePointerDown,
    handleVolumeWheel: volumeControl.handleVolumeWheel,
    formatTime: formatTrackDuration,
  };
}
