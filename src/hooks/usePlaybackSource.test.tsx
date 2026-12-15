import React from "react";
import { act, renderHook } from "@testing-library/react";
import { SettingsProvider } from "../contexts/SettingsContext";
import { usePlaybackSource, type DownloadedCopy } from "./usePlaybackSource";

const network = vi.hoisted(() => ({ cellular: false }));
vi.mock("./useIsCellular", () => ({ useIsCellular: () => network.cellular }));

const copies: Record<string, DownloadedCopy> = {
  low: { url: "file:///low.mp3", quality: "192" },
  best: { url: "file:///best.flac", quality: "original" },
};
const copyOf = (id: string) => copies[id];

const wrapper = ({ children }: { children: React.ReactNode }) => <SettingsProvider>{children}</SettingsProvider>;

function render(serverReachable = true) {
  return renderHook(({ reachable }) => usePlaybackSource(copyOf, reachable), {
    wrapper,
    initialProps: { reachable: serverReachable },
  });
}

describe("usePlaybackSource", () => {
  beforeEach(() => {
    localStorage.clear();
    network.cellular = false;
  });

  it("streams a lower-quality download when the server does better, and plays an equal one locally", () => {
    const { result } = render();
    let low: string | undefined;
    let best: string | undefined;
    act(() => {
      low = result.current.downloadedUrl("low");
      best = result.current.downloadedUrl("best");
    });
    expect(low).toBeUndefined();
    expect(best).toBe("file:///best.flac");
    expect(result.current.sourceOf("low")).toBe("server");
    expect(result.current.sourceOf("best")).toBe("device");
  });

  it("plays the download on cellular, where the server streams at 192 kbps", () => {
    network.cellular = true;
    const { result } = render();
    expect(result.current.downloadedUrl("low")).toBe("file:///low.mp3");
  });

  it("always plays the download while the server can't be reached", () => {
    const { result } = render(false);
    expect(result.current.downloadedUrl("low")).toBe("file:///low.mp3");
  });

  it("follows the user's pick for a song", () => {
    const { result } = render();
    act(() => result.current.pickSource("low", "device"));
    let url: string | undefined;
    act(() => {
      url = result.current.downloadedUrl("low");
    });
    expect(url).toBe("file:///low.mp3");
    expect(result.current.sourceOf("low")).toBe("device");
  });

  it("streams songs that aren't downloaded", () => {
    const { result } = render();
    act(() => void result.current.downloadedUrl("other"));
    expect(result.current.sourceOf("other")).toBe("server");
  });
});
