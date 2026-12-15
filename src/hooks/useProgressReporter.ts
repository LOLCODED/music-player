import { useCallback, useRef } from "react";

// Report progress to the context only when it moves by at least this many
// percentage points, so frequent time updates don't re-render every context
// consumer.
const PROGRESS_REPORT_STEP = 1;

export function useProgressReporter(onSeek: (progress: number) => void) {
  const lastReportedRef = useRef(0);

  const report = useCallback(
    (time: number, total: number) => {
      if (total <= 0) return;
      const progress = (time / total) * 100;
      if (Math.abs(progress - lastReportedRef.current) >= PROGRESS_REPORT_STEP) {
        lastReportedRef.current = progress;
        onSeek(progress);
      }
    },
    [onSeek]
  );

  const reset = useCallback((progress = 0) => {
    lastReportedRef.current = progress;
  }, []);

  return { report, reset };
}

export function displayProgressFor(
  isDragging: boolean,
  dragProgress: number,
  currentTime: number,
  duration: number
): number {
  if (isDragging) return dragProgress;
  return duration > 0 ? (currentTime / duration) * 100 : 0;
}
