import React, { useState } from "react";
import { CircleAlert, CircleCheck, Download } from "lucide-react";
import type { SubsonicSong } from "../types/subsonic";
import { useDownloads, useOfflineLibrary, useSongDownloadStatus } from "../contexts/DownloadsContext";
import { collectionsContaining } from "../utils/offlineIndex";
import ActionSheet, { type ActionSheetSection } from "./ActionSheet";
import DownloadProgressIcon from "./DownloadProgressIcon";

interface SongDownloadButtonProps {
  song: SubsonicSong;
  className: string;
}

const LABELS = {
  none: "Download",
  downloading: "Downloading",
  downloaded: "Downloaded",
  failed: "Download failed",
} as const;

const SongDownloadSheet: React.FC<{ song: SubsonicSong; onClose: () => void }> = ({ song, onClose }) => {
  const { removeSong, retryFailed } = useDownloads();
  const { library } = useOfflineLibrary();
  const status = useSongDownloadStatus(song.id);
  const containing = library ? collectionsContaining(library, song.id) : [];
  const sections: ActionSheetSection[] = [];
  if (status === "failed") sections.push({ items: [{ label: "Retry download", onSelect: () => void retryFailed() }] });
  if (!containing.length) {
    const label = status === "downloaded" ? "Remove download" : "Cancel download";
    sections.push({ items: [{ label, danger: true, onSelect: () => void removeSong(song.id) }] });
  } else {
    const names = containing.map((c) => `“${c.item.name}”`).join(", ");
    sections.push({ label: `Kept with ${names}. Remove that download to delete this song.`, items: [] });
  }
  return <ActionSheet title={song.title} sections={sections} onClose={onClose} />;
};

/** Downloads one song, or shows that it's downloading or downloaded. */
const SongDownloadButton: React.FC<SongDownloadButtonProps> = ({ song, className }) => {
  const { available, canDownload, requestDownload } = useDownloads();
  const status = useSongDownloadStatus(song.id);
  const [sheetOpen, setSheetOpen] = useState(false);
  if (!available || (status === "none" && !canDownload)) return null;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (status === "none") requestDownload({ kind: "songs", title: song.title, songs: [song] });
    else setSheetOpen(true);
  };

  return (
    <>
      <button
        className={`btn-icon ${className} download-status is-${status}`}
        onClick={handleClick}
        aria-label={LABELS[status]}
        title={LABELS[status]}
      >
        {status === "none" && <Download size={14} />}
        {status === "downloading" && <DownloadProgressIcon progress={0} />}
        {status === "downloaded" && <CircleCheck size={14} />}
        {status === "failed" && <CircleAlert size={14} />}
      </button>
      {sheetOpen && (
        // The sheet is portalled, but React still bubbles its clicks to the row, which would play the song.
        <span onClick={(e) => e.stopPropagation()}>
          <SongDownloadSheet song={song} onClose={() => setSheetOpen(false)} />
        </span>
      )}
    </>
  );
};

export default SongDownloadButton;
