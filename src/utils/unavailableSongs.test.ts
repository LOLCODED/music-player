import { removeSongMessage, unavailableLabel } from "./unavailableSongs";

describe("unavailableSongs", () => {
  it("stays quiet when nothing is hidden", () => {
    expect(unavailableLabel(0)).toBe("");
    expect(removeSongMessage("One", 0)).toBe('Remove "One" from this playlist?');
  });

  it("says what else is cleared", () => {
    expect(unavailableLabel(8)).toBe("8 unavailable");
    expect(removeSongMessage("One", 1)).toContain("clears 1 unavailable song the");
    expect(removeSongMessage("One", 8)).toContain("clears 8 unavailable songs the");
  });
});
