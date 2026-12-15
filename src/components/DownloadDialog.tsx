import React, { useEffect, useMemo, useState } from "react";
import type { SubsonicSong } from "../types/subsonic";
import { STREAM_QUALITIES, type StreamQuality } from "../types/settings";
import type { DownloadTarget } from "../contexts/DownloadsContext";
import { useSettings } from "../contexts/SettingsContext";
import { Downloads } from "../services/DownloadsPlugin";
import { estimateBytes, type OfflineLibrary } from "../utils/offlineIndex";
import { formatBytes } from "../utils/formatBytes";
import Modal from "./Modal";
import StorageBar from "./StorageBar";

interface DownloadDialogProps {
  target: DownloadTarget;
  library: OfflineLibrary | undefined;
  // Space already taken by downloads, shown apart from other apps.
  downloadedBytes: number;
  onConfirm: (quality: StreamQuality) => void;
  onClose: () => void;
}

const QUALITY_HINTS: Record<StreamQuality, string> = {
  original: "Exactly as stored on the server",
  "320": "Near-lossless, about 2.4 MB a minute",
  "192": "Great on headphones, about 1.4 MB a minute",
  "128": "Smallest, about 1 MB a minute",
};

function qualityLabel(quality: StreamQuality, songs: SubsonicSong[]): string {
  if (quality !== "original") return `${quality} kbps MP3`;
  const formats = [...new Set(songs.map((s) => s.suffix?.toUpperCase()).filter(Boolean))];
  return formats.length === 1 ? `Original (${formats[0]})` : "Original";
}

function uniqueNewSongs(songs: SubsonicSong[], library: OfflineLibrary | undefined): SubsonicSong[] {
  const seen = new Set<string>();
  return songs.filter((song) => {
    if (seen.has(song.id) || library?.songs[song.id]) return false;
    seen.add(song.id);
    return true;
  });
}

function useStorage() {
  const [storage, setStorage] = useState<{ available: number; total: number } | null>(null);
  useEffect(() => {
    let active = true;
    Downloads.getStorage()
      .then((result) => active && setStorage(result))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return storage;
}

const DownloadDialog: React.FC<DownloadDialogProps> = ({ target, library, downloadedBytes, onConfirm, onClose }) => {
  const { downloadQuality } = useSettings();
  const [quality, setQuality] = useState<StreamQuality>(downloadQuality);
  const storage = useStorage();
  const newSongs = useMemo(() => uniqueNewSongs(target.songs, library), [target.songs, library]);
  const sizes = useMemo(
    () => Object.fromEntries(STREAM_QUALITIES.map((q) => [q, newSongs.reduce((sum, s) => sum + estimateBytes(s, q), 0)])),
    [newSongs]
  ) as Record<StreamQuality, number>;
  const alreadySaved = new Set(target.songs.map((s) => s.id)).size - newSongs.length;
  const needed = sizes[quality];
  const tooBig = !!storage && needed > storage.available;

  return (
    <Modal title={`Download ${target.title}`} onClose={onClose} className="download-dialog">
      <p>
        {newSongs.length === 1 ? "1 song" : `${newSongs.length} songs`}
        {alreadySaved > 0 && ` · ${alreadySaved} already downloaded`}
      </p>
      <div className="download-quality-list" role="radiogroup" aria-label="Download quality">
        {STREAM_QUALITIES.map((option) => (
          <button
            key={option}
            role="radio"
            aria-checked={quality === option}
            className={`download-quality-option${quality === option ? " is-selected" : ""}`}
            onClick={() => setQuality(option)}
          >
            <span className="download-quality-text">
              <span className="download-quality-label">{qualityLabel(option, newSongs)}</span>
              <span className="download-quality-hint">{QUALITY_HINTS[option]}</span>
            </span>
            <span className="download-quality-size">{newSongs.length ? `~${formatBytes(sizes[option])}` : "—"}</span>
          </button>
        ))}
      </div>
      {storage && (
        <StorageBar
          total={storage.total}
          available={storage.available}
          downloads={downloadedBytes}
          pending={needed}
        />
      )}
      {tooBig && <p className="download-warning">Not enough free space on this iPhone for this quality.</p>}
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" onClick={() => onConfirm(quality)} disabled={tooBig}>
          Download{newSongs.length ? ` · ${formatBytes(needed)}` : ""}
        </button>
      </div>
    </Modal>
  );
};

export default DownloadDialog;
