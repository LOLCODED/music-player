import { fireEvent, render, screen } from "@testing-library/react";
import PlaybackSourceButton from "./PlaybackSourceButton";

const mocks = vi.hoisted(() => ({
  download: undefined as unknown,
  source: "device" as "device" | "server" | undefined,
  offline: false,
  setSource: vi.fn(),
}));

vi.mock("../../contexts/DownloadsContext", () => ({ useDownloadedSong: () => mocks.download }));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ isOffline: mocks.offline }) }));
vi.mock("../../contexts/MusicPlayerContext", () => ({
  useMusicPlayer: () => ({ currentSongSource: mocks.source, setCurrentSongSource: mocks.setSource }),
}));
vi.mock("../../hooks/useStreamingQuality", () => ({ useStreamingQuality: () => "original" }));

const DOWNLOAD = { quality: "320", song: { id: "s1", suffix: "flac" } };

describe("PlaybackSourceButton", () => {
  beforeEach(() => {
    mocks.download = DOWNLOAD;
    mocks.source = "device";
    mocks.offline = false;
    mocks.setSource.mockClear();
  });

  it("shows nothing for a song that isn't downloaded", () => {
    mocks.download = undefined;
    const { container } = render(<PlaybackSourceButton songId="s1" title="Night Drive" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("badges where the song plays from and at what quality", () => {
    render(<PlaybackSourceButton songId="s1" title="Night Drive" />);
    expect(screen.getByRole("button", { name: "Playing from this iPhone, 320" })).toHaveTextContent("320");
    mocks.source = "server";
    render(<PlaybackSourceButton songId="s1" title="Night Drive" />);
    expect(screen.getByRole("button", { name: "Streaming from your server, FLAC" })).toBeInTheDocument();
  });

  it("switches to the server from the sheet", () => {
    render(<PlaybackSourceButton songId="s1" title="Night Drive" />);
    fireEvent.click(screen.getByRole("button", { name: /Playing from this iPhone/ }));
    expect(screen.getByRole("radio", { name: /This iPhone/ })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: /Server/ }));
    expect(mocks.setSource).toHaveBeenCalledWith("server");
  });

  it("can't switch to the server while offline", () => {
    mocks.offline = true;
    mocks.source = "server";
    render(<PlaybackSourceButton songId="s1" title="Night Drive" />);
    fireEvent.click(screen.getByRole("button", { name: /Playing from this iPhone/ }));
    expect(screen.getByRole("radio", { name: /Server/ })).toBeDisabled();
  });
});
