import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, Trash2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useDownloads, useOfflineLibrary } from "../contexts/DownloadsContext";
import { Downloads } from "../services/DownloadsPlugin";
import type { OfflineState } from "../services/offlineStore";
import { useCoverArtUrl } from "../hooks/useCoverArt";
import { collectionStatus, totalBytes } from "../utils/offlineSelectors";
import type { CollectionKind, OfflineLibrary } from "../utils/offlineIndex";
import { formatBytes } from "../utils/formatBytes";
import { DEFAULT_ALBUM_ART } from "../utils/defaultArt";
import PageTitle from "../components/PageTitle";
import StorageBar from "../components/StorageBar";
import ConfirmDialog from "../components/ConfirmDialog";

interface DownloadRowData {
  key: string;
  title: string;
  subtitle: string;
  coverArt?: string;
  to?: string;
  onRemove: () => void;
}

interface PendingRemoval {
  title: string;
  message: string;
  run: () => Promise<void>;
}

function bytesOf(state: OfflineState, library: OfflineLibrary, songIds: string[]): number {
  return songIds.reduce((sum, id) => sum + (state.files[library.songs[id]?.file ?? ""] ?? 0), 0);
}

function collectionRows(
  state: OfflineState,
  library: OfflineLibrary,
  kind: CollectionKind,
  remove: (kind: CollectionKind, id: string, name: string) => void
): DownloadRowData[] {
  return Object.values(library.collections)
    .filter((c) => c.kind === kind)
    .sort((a, b) => a.item.name.localeCompare(b.item.name))
    .map(({ item, songIds }) => {
      const status = collectionStatus(state, library, kind, item.id);
      const progress = status.downloaded < status.total ? `${status.downloaded} of ${status.total} songs` : `${status.total} songs`;
      return {
        key: `${kind}:${item.id}`,
        title: item.name,
        subtitle: `${progress} · ${formatBytes(bytesOf(state, library, songIds))}${status.failed ? ` · ${status.failed} failed` : ""}`,
        coverArt: item.coverArt,
        to: `/${kind}/${item.id}`,
        onRemove: () => remove(kind, item.id, item.name),
      };
    });
}

function songRows(state: OfflineState, library: OfflineLibrary, remove: (id: string, title: string) => void): DownloadRowData[] {
  return Object.values(library.songs)
    .filter((entry) => entry.pinned)
    .sort((a, b) => a.song.title.localeCompare(b.song.title))
    .map(({ song, file }) => ({
      key: song.id,
      title: song.title,
      subtitle: `${song.artist} · ${file in state.files ? formatBytes(state.files[file]) : "Downloading"}`,
      coverArt: song.coverArt,
      onRemove: () => remove(song.id, song.title),
    }));
}

const DownloadRow: React.FC<{ row: DownloadRowData; coverUrl: (id?: string) => string }> = ({ row, coverUrl }) => {
  const navigate = useNavigate();
  const open = row.to ? () => navigate(row.to!) : undefined;
  return (
    <div className="download-row">
      <button className="download-row-main" onClick={open} disabled={!open}>
        <img
          className="download-row-art"
          src={coverUrl(row.coverArt)}
          alt=""
          loading="lazy"
          onError={(e) => ((e.target as HTMLImageElement).src = DEFAULT_ALBUM_ART)}
        />
        <span className="download-row-text">
          <span className="download-row-title">{row.title}</span>
          <span className="download-row-subtitle">{row.subtitle}</span>
        </span>
        {open && <ChevronRight size={16} className="download-row-chevron" aria-hidden="true" />}
      </button>
      <button className="btn-icon danger" onClick={row.onRemove} aria-label={`Remove ${row.title}`} title="Remove download">
        <Trash2 size={15} />
      </button>
    </div>
  );
};

const DownloadSection: React.FC<{ label: string; rows: DownloadRowData[]; coverUrl: (id?: string) => string }> = ({ label, rows, coverUrl }) =>
  rows.length ? (
    <>
      <div className="settings-section-label">{label}</div>
      {rows.map((row) => <DownloadRow key={row.key} row={row} coverUrl={coverUrl} />)}
    </>
  ) : null;

function useDeviceStorage(fileCount: number) {
  const [storage, setStorage] = useState<{ available: number; total: number } | null>(null);
  useEffect(() => {
    Downloads.getStorage().then(setStorage).catch(() => {});
  }, [fileCount]);
  return storage;
}

const ActivitySummary: React.FC<{ state: OfflineState }> = ({ state }) => {
  const { canDownload, retryFailed } = useDownloads();
  const active = Object.values(state.progress);
  const failed = Object.keys(state.failed).length;
  if (!active.length && !failed) return null;
  const progress = active.reduce((sum, p) => sum + p, 0) / Math.max(active.length, 1);
  return (
    <div className="download-activity">
      {active.length > 0 && (
        <>
          <span>Downloading {active.length} {active.length === 1 ? "file" : "files"}</span>
          <div className="download-activity-bar"><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>
        </>
      )}
      {failed > 0 && (
        <span className="download-activity-failed">
          {failed} failed
          {canDownload && <button className="btn" onClick={() => void retryFailed()}>Retry</button>}
        </span>
      )}
    </div>
  );
};

const DownloadsPage: React.FC = () => {
  const { subsonicService } = useAuth();
  const { available, removeSong, removeCollection, removeAll } = useDownloads();
  const { state, library } = useOfflineLibrary();
  const coverUrl = useCoverArtUrl(subsonicService);
  const storage = useDeviceStorage(Object.keys(state.files).length);
  const [pending, setPending] = useState<PendingRemoval | null>(null);

  const sections = useMemo(() => {
    if (!library) return null;
    const askCollection = (kind: CollectionKind, id: string, name: string) =>
      setPending({ title: "Remove Download", message: `Remove "${name}" from this iPhone? Songs also kept elsewhere stay.`, run: () => removeCollection(kind, id) });
    const askSong = (id: string, title: string) =>
      setPending({ title: "Remove Download", message: `Remove "${title}" from this iPhone?`, run: () => removeSong(id) });
    return {
      playlists: collectionRows(state, library, "playlist", askCollection),
      albums: collectionRows(state, library, "album", askCollection),
      songs: songRows(state, library, askSong),
    };
  }, [state, library, removeCollection, removeSong]);
  const isEmpty = !sections || (!sections.playlists.length && !sections.albums.length && !sections.songs.length);

  return (
    <div className="page">
      <div className="page-header">
        <span className="page-header-title desktop-only">Downloads</span>
        <PageTitle title="Downloads" phoneOnly />
      </div>
      <div className="settings-body">
        {!available ? (
          <p className="settings-hint">Downloads for offline listening are available in the Cascade iPhone app.</p>
        ) : (
          <>
            {storage && <StorageBar total={storage.total} available={storage.available} downloads={totalBytes(state.files)} />}
            <ActivitySummary state={state} />
            {isEmpty && (
              <p className="settings-hint">
                Nothing downloaded yet. Use the download button on a playlist, album or song to keep it on this iPhone for when your server is off.
              </p>
            )}
            <DownloadSection label="Playlists" rows={sections?.playlists ?? []} coverUrl={coverUrl} />
            <DownloadSection label="Albums" rows={sections?.albums ?? []} coverUrl={coverUrl} />
            <DownloadSection label="Songs" rows={sections?.songs ?? []} coverUrl={coverUrl} />
            {Object.keys(state.files).length > 0 && (
              <button
                className="btn btn-danger download-remove-all"
                onClick={() => setPending({ title: "Remove All Downloads", message: "Delete every downloaded song from this iPhone?", run: removeAll })}
              >
                Remove all downloads
              </button>
            )}
          </>
        )}
      </div>
      {pending && (
        <ConfirmDialog
          title={pending.title}
          message={pending.message}
          confirmLabel="Remove"
          destructive
          onConfirm={() => {
            void pending.run();
            setPending(null);
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
};

export default DownloadsPage;
