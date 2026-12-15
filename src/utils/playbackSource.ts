import type { PlaybackSourceRule, StreamQuality } from "../types/settings";

export type PlaybackSourceKind = "device" | "server";

const QUALITY_RANK: Record<StreamQuality, number> = { original: 4, "320": 3, "192": 2, "128": 1 };

/** Where a downloaded song plays from when nobody has picked for it. */
export function preferredSource(
  rule: PlaybackSourceRule,
  downloaded: StreamQuality,
  streaming: StreamQuality
): PlaybackSourceKind {
  if (rule !== "best") return rule;
  return QUALITY_RANK[downloaded] >= QUALITY_RANK[streaming] ? "device" : "server";
}

/** Short label for a quality, naming the file type when it's the original. */
export function qualityBadge(quality: StreamQuality, suffix?: string): string {
  if (quality !== "original") return quality;
  return suffix ? suffix.toUpperCase() : "Original";
}

export function qualityDescription(quality: StreamQuality, suffix?: string): string {
  return quality === "original" ? `Original ${suffix?.toUpperCase() ?? ""}`.trim() : `${quality} kbps`;
}
