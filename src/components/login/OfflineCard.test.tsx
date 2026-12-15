import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { OfflineState } from "../../services/offlineStore";
import type { SubsonicSong } from "../../types/subsonic";
import { emptyLibrary, withCollection, withSongs, type OfflineCollection } from "../../utils/offlineIndex";
import OfflineCard from "./OfflineCard";

const openOffline = vi.fn();
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ openOffline }) }));

const connection = "https://music.example.com|me";
const song = { id: "1", title: "Night Drive", suffix: "mp3" } as SubsonicSong;
const playlist = { kind: "playlist", item: { id: "p1", name: "Road Trip" }, songIds: ["1"], quality: "320" } as OfflineCollection;
const library = withCollection(withSongs(emptyLibrary(connection), [song], "320", false), playlist, [song]);
const state = {
  root: "file:///offline/",
  index: { version: 1, libraries: { [connection]: library } },
  files: { [library.songs["1"].file]: 2_000_000 },
} as unknown as OfflineState;
const downloaded = { connection, serverUrl: "https://music.example.com", username: "me", songCount: 1 };

const Where = () => {
  const location = useLocation();
  return <div data-testid="where">{location.pathname + JSON.stringify(location.state)}</div>;
};

function renderCard() {
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<OfflineCard state={state} library={downloaded} showAccount={false} />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("OfflineCard", () => {
  beforeEach(() => openOffline.mockClear());

  it("shows what's on this iPhone with its playlists", () => {
    renderCard();
    expect(screen.getByText("1 song · 2.00 MB")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Road Trip/ })).toBeInTheDocument();
  });

  it("opens a playlist offline", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: /Road Trip/ }));
    expect(openOffline).toHaveBeenCalledWith("https://music.example.com", "me");
    expect(screen.getByTestId("where")).toHaveTextContent("/playlist/p1");
  });

  it("shuffles everything from the offline home", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Shuffle all downloads" }));
    expect(screen.getByTestId("where")).toHaveTextContent('/offline{"shuffleAll":true}');
  });
});
