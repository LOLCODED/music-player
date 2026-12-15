import React, { useState } from "react";
import { MoreHorizontal, Star } from "lucide-react";
import type { SubsonicSong } from "../types/subsonic";
import { useSongDownloadSections } from "../hooks/useSongDownloadSections";
import ActionSheet, { type ActionSheetItem } from "./ActionSheet";

interface SongActionsMenuProps {
  song: SubsonicSong;
  starred: boolean;
  onToggleStar: () => void;
  // What else this list can do with the song, e.g. remove it from the playlist.
  items?: ActionSheetItem[];
}

const SongActionsSheet: React.FC<SongActionsMenuProps & { onClose: () => void }> = ({
  song,
  starred,
  onToggleStar,
  items = [],
  onClose,
}) => {
  const downloadSections = useSongDownloadSections(song);
  const favorite: ActionSheetItem = {
    label: starred ? "Remove from favorites" : "Add to favorites",
    Icon: Star,
    onSelect: onToggleStar,
  };
  return (
    <ActionSheet
      title={song.title}
      sections={[{ items: [favorite, ...items] }, ...downloadSections]}
      onClose={onClose}
    />
  );
};

/** A row's song actions behind one button, for phones. */
const SongActionsMenu: React.FC<SongActionsMenuProps> = (props) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="btn-icon track-row-action"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={`More for ${props.song.title}`}
        aria-haspopup="dialog"
      >
        <MoreHorizontal size={16} />
      </button>
      {open && (
        // The sheet is portalled, but React still bubbles its clicks to the row, which would play the song.
        <span onClick={(e) => e.stopPropagation()}>
          <SongActionsSheet {...props} onClose={() => setOpen(false)} />
        </span>
      )}
    </>
  );
};

export default SongActionsMenu;
