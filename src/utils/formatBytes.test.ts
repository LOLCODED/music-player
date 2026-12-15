import { describe, expect, it } from "vitest";
import { formatBytes } from "./formatBytes";

describe("formatBytes", () => {
  it("uses decimal units with precision that shrinks as values grow", () => {
    expect(formatBytes(850_000)).toBe("850 KB");
    expect(formatBytes(12_345_678)).toBe("12.3 MB");
    expect(formatBytes(1_240_000_000)).toBe("1.24 GB");
    expect(formatBytes(128_000_000_000)).toBe("128 GB");
  });

  it("shows nothing as zero megabytes", () => {
    expect(formatBytes(0)).toBe("0 MB");
    expect(formatBytes(NaN)).toBe("0 MB");
  });
});
