import React, { useState } from "react";
import { Cloud, Smartphone } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useDownloadedSong } from "../../contexts/DownloadsContext";
import { useMusicPlayer } from "../../contexts/MusicPlayerContext";
import { useStreamingQuality } from "../../hooks/useStreamingQuality";
import { qualityBadge, qualityDescription, type PlaybackSourceKind } from "../../utils/playbackSource";
import ChoiceOption from "../ChoiceOption";
import Modal from "../Modal";

const ICONS = { device: Smartphone, server: Cloud };

/**
 * For a downloaded song: shows whether it's playing from this iPhone or the
 * server, at what quality, and opens a sheet to switch between them.
 */
const PlaybackSourceButton: React.FC<{ songId: string; title: string }> = ({ songId, title }) => {
  const download = useDownloadedSong(songId);
  const { currentSongSource, setCurrentSongSource } = useMusicPlayer();
  const { isOffline } = useAuth();
  const streaming = useStreamingQuality();
  const [open, setOpen] = useState(false);
  if (!download) return null;

  const suffix = download.song.suffix;
  const source: PlaybackSourceKind = isOffline ? "device" : currentSongSource ?? "device";
  const badge = qualityBadge(source === "device" ? download.quality : streaming, suffix);
  const label = source === "device" ? `Playing from this iPhone, ${badge}` : `Streaming from your server, ${badge}`;
  const Icon = ICONS[source];
  const choose = (kind: PlaybackSourceKind) => {
    if (kind !== source) setCurrentSongSource(kind);
  };

  return (
    <>
      <button className={`playback-source is-${source}`} onClick={() => setOpen(true)} aria-label={label} title={label}>
        <Icon size={20} aria-hidden="true" />
        <span className="playback-source-badge" aria-hidden="true">{badge}</span>
      </button>
      {open && (
        <Modal title={`Play “${title}” from`} onClose={() => setOpen(false)} className="action-sheet playback-source-sheet">
          <div className="choice-list" role="radiogroup" aria-label="Play from">
            <ChoiceOption
              Icon={Smartphone}
              label="This iPhone"
              hint={`Downloaded · ${qualityDescription(download.quality, suffix)} · works offline`}
              selected={source === "device"}
              onSelect={() => choose("device")}
            />
            <ChoiceOption
              Icon={Cloud}
              label="Server"
              hint={isOffline ? "Can't reach your server right now" : `Streams · ${qualityDescription(streaming, suffix)} · uses data`}
              selected={source === "server"}
              onSelect={() => choose("server")}
              disabled={isOffline}
            />
          </div>
          <p className="playback-source-note">
            Switching keeps your place in the song. Choose the default in Settings › Downloads.
          </p>
          <button className="action-sheet-done" onClick={() => setOpen(false)}>
            Done
          </button>
        </Modal>
      )}
    </>
  );
};

export default PlaybackSourceButton;
