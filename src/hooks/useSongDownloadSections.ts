import { CircleX, Download, RotateCw } from "lucide-react";
import type { SubsonicSong } from "../types/subsonic";
import { useDownloads, useOfflineLibrary, useSongDownloadStatus } from "../contexts/DownloadsContext";
import { collectionsContaining } from "../utils/offlineIndex";
import type { ActionSheetSection } from "../components/ActionSheet";

/**
 * The download options for one song, for an action sheet. Reads live download
 * progress, so only call it from a sheet that is open.
 */
export function useSongDownloadSections(song: SubsonicSong): ActionSheetSection[] {
  const { available, canDownload, requestDownload, removeSong, retryFailed } = useDownloads();
  const { library } = useOfflineLibrary();
  const status = useSongDownloadStatus(song.id);
  if (!available) return [];
  if (status === "none") {
    if (!canDownload) return [];
    const download = () => requestDownload({ kind: "songs", title: song.title, songs: [song] });
    return [{ items: [{ label: "Download", Icon: Download, onSelect: download }] }];
  }

  const sections: ActionSheetSection[] = [];
  if (status === "failed") {
    sections.push({ items: [{ label: "Retry download", Icon: RotateCw, onSelect: () => void retryFailed() }] });
  }
  const containing = library ? collectionsContaining(library, song.id) : [];
  if (containing.length) {
    const names = containing.map((c) => `“${c.item.name}”`).join(", ");
    sections.push({ label: `Downloaded with ${names}. Remove that download to delete this song.`, items: [] });
  } else {
    const label = status === "downloaded" ? "Remove download" : "Cancel download";
    sections.push({ items: [{ label, Icon: CircleX, danger: true, onSelect: () => void removeSong(song.id) }] });
  }
  return sections;
}
