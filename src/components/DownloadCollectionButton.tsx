import React, { useState } from "react";
import { CircleAlert, CircleCheck, Download } from "lucide-react";
import type { SubsonicAlbum, SubsonicPlaylist, SubsonicSong } from "../types/subsonic";
import { useCollectionDownloadStatus, useDownloads, type DownloadTarget } from "../contexts/DownloadsContext";
import type { CollectionDownloadStatus } from "../utils/offlineSelectors";
import ActionSheet, { type ActionSheetSection } from "./ActionSheet";
import DownloadProgressIcon from "./DownloadProgressIcon";

type DownloadCollectionButtonProps =
  | { kind: "playlist"; item: SubsonicPlaylist; songs: SubsonicSong[] }
  | { kind: "album"; item: SubsonicAlbum; songs: SubsonicSong[] };

function summary(status: CollectionDownloadStatus): string {
  const { downloaded, total, downloading, failed } = status;
  if (failed) return `${downloaded} of ${total} downloaded · ${failed} failed`;
  if (downloading) return `Downloading ${downloaded} of ${total}`;
  return total === 1 ? "1 song downloaded" : `${total} songs downloaded`;
}

function sheetSections(
  status: CollectionDownloadStatus,
  actions: { retry: () => void; remove: () => void }
): ActionSheetSection[] {
  const items = [
    ...(status.failed ? [{ label: "Retry failed songs", onSelect: actions.retry }] : []),
    { label: status.downloading ? "Cancel download" : "Remove download", danger: true, onSelect: actions.remove },
  ];
  return [{ label: summary(status), items }];
}

/** Downloads a whole playlist or album, then shows its progress and lets it be removed. */
const DownloadCollectionButton: React.FC<DownloadCollectionButtonProps> = (props) => {
  const { kind, item, songs } = props;
  const { available, canDownload, requestDownload, removeCollection, retryFailed } = useDownloads();
  const status = useCollectionDownloadStatus(kind, item.id);
  const [sheetOpen, setSheetOpen] = useState(false);
  if (!available || (!status.saved && !canDownload)) return null;

  const handleClick = () => {
    if (status.saved) setSheetOpen(true);
    else requestDownload({ ...props, title: item.name } as DownloadTarget);
  };
  const complete = status.saved && status.downloaded === status.total;
  const label = !status.saved ? "Download" : complete ? "Downloaded" : status.failed ? "Download incomplete" : "Downloading";

  return (
    <>
      <button
        className={`btn download-collection${complete ? " btn-toggled" : ""}`}
        onClick={handleClick}
        disabled={!status.saved && songs.length === 0}
        aria-label={label}
        title={label}
      >
        {!status.saved && <Download size={14} />}
        {complete && <CircleCheck size={14} />}
        {status.saved && !complete && !status.failed && <DownloadProgressIcon progress={status.progress} />}
        {status.saved && !complete && status.failed > 0 && <CircleAlert size={14} />}
        {status.saved && !complete && <span className="download-collection-count">{Math.floor(status.progress * 100)}%</span>}
      </button>
      {sheetOpen && (
        <ActionSheet
          title={item.name}
          sections={sheetSections(status, {
            retry: () => void retryFailed(),
            remove: () => void removeCollection(kind, item.id),
          })}
          onClose={() => setSheetOpen(false)}
        />
      )}
    </>
  );
};

export default DownloadCollectionButton;
