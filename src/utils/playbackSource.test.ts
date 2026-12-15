import { describe, expect, it } from "vitest";
import { preferredSource, qualityBadge, qualityDescription } from "./playbackSource";

describe("preferredSource", () => {
  it("plays the download unless the server streams better, by default", () => {
    expect(preferredSource("best", "320", "original")).toBe("server");
    expect(preferredSource("best", "320", "320")).toBe("device");
    expect(preferredSource("best", "320", "192")).toBe("device");
    expect(preferredSource("best", "original", "original")).toBe("device");
  });

  it("follows a fixed rule whatever the qualities", () => {
    expect(preferredSource("device", "128", "original")).toBe("device");
    expect(preferredSource("server", "original", "128")).toBe("server");
  });
});

describe("quality labels", () => {
  it("names the file type for originals and the bitrate otherwise", () => {
    expect(qualityBadge("original", "flac")).toBe("FLAC");
    expect(qualityBadge("original")).toBe("Original");
    expect(qualityBadge("320", "flac")).toBe("320");
    expect(qualityDescription("original", "flac")).toBe("Original FLAC");
    expect(qualityDescription("192")).toBe("192 kbps");
  });
});
