import { vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { SubsonicSong } from "../types/subsonic";
import SongActionsMenu from "./SongActionsMenu";

const song = { id: "s1", title: "Blue in Green" } as SubsonicSong;

function renderInRow(onRowClick: () => void, onToggleStar = vi.fn(), onRemove = vi.fn()) {
  render(
    <div onClick={onRowClick}>
      <SongActionsMenu
        song={song}
        starred={false}
        onToggleStar={onToggleStar}
        items={[{ label: "Remove from playlist", onSelect: onRemove }]}
      />
    </div>
  );
  return { onToggleStar, onRemove };
}

describe("SongActionsMenu", () => {
  it("opens the song's actions without playing it", () => {
    const onRowClick = vi.fn();
    renderInRow(onRowClick);

    fireEvent.click(screen.getByRole("button", { name: "More for Blue in Green" }));

    expect(screen.getByRole("button", { name: "Add to favorites" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove from playlist" })).toBeInTheDocument();
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("runs the chosen action and closes, still without playing the song", () => {
    const onRowClick = vi.fn();
    const { onRemove } = renderInRow(onRowClick);

    fireEvent.click(screen.getByRole("button", { name: "More for Blue in Green" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove from playlist" }));

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRowClick).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("leaves download options out where downloads aren't available", () => {
    renderInRow(vi.fn());
    fireEvent.click(screen.getByRole("button", { name: "More for Blue in Green" }));
    expect(screen.queryByRole("button", { name: "Download" })).not.toBeInTheDocument();
  });
});
