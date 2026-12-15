import React from "react";
import { useNavigate } from "react-router-dom";
import { Play, Shuffle } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import type { OfflineState } from "../../services/offlineStore";
import { libraryBytes, type DownloadedLibrary } from "../../utils/offlineSelectors";
import { formatBytes } from "../../utils/formatBytes";
import { songCount } from "../../utils/songCount";
import { SHUFFLE_ON_OPEN } from "../../utils/offlineNavigation";
import OfflineShelf from "../offline/OfflineShelf";
import { OFFLINE_HOME_ITEM } from "../navItems";

interface OfflineCardProps {
  state: OfflineState;
  library: DownloadedLibrary;
  // Several accounts have downloads, so each card names its own.
  showAccount: boolean;
}

/** Downloaded music on this device, playable without signing in or reaching the server. */
const OfflineCard: React.FC<OfflineCardProps> = ({ state, library, showAccount }) => {
  const { openOffline } = useAuth();
  const navigate = useNavigate();
  const index = state.index.libraries[library.connection];
  const open = (path: string, navigationState?: object) => {
    openOffline(library.serverUrl, library.username);
    navigate(path, { replace: true, state: navigationState });
  };

  return (
    <section className="liner-offline" aria-label={`Downloaded music${showAccount ? ` for ${library.username}` : ""}`}>
      <div className="liner-offline-head">
        <span className="liner-heading">On this iPhone{showAccount ? ` · ${library.username}` : ""}</span>
        <span className="liner-offline-meta">
          {songCount(library.songCount)} · {formatBytes(libraryBytes(state, index))}
        </span>
      </div>
      <OfflineShelf state={state} library={index} onOpen={(id) => open(`/playlist/${id}`)} />
      <div className="liner-offline-actions">
        <button className="liner-offline-play" onClick={() => open(OFFLINE_HOME_ITEM.to)}>
          <Play size={14} fill="currentColor" aria-hidden="true" /> Play offline
        </button>
        <button
          className="liner-offline-shuffle"
          onClick={() => open(OFFLINE_HOME_ITEM.to, SHUFFLE_ON_OPEN)}
          aria-label="Shuffle all downloads"
          title="Shuffle all downloads"
        >
          <Shuffle size={18} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};

export default OfflineCard;
