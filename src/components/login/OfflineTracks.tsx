import React, { useEffect, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { downloadsAvailable } from "../../services/DownloadsPlugin";
import { offlineStore } from "../../services/offlineStore";
import { downloadedLibraries } from "../../utils/offlineSelectors";
import { trackNumber } from "../../utils/trackNumber";

/** Downloaded music on this device, playable without signing in or reaching the server. */
const OfflineTracks: React.FC<{ firstNumber: number }> = ({ firstNumber }) => {
  const { openOffline } = useAuth();
  const navigate = useNavigate();
  const state = useSyncExternalStore(offlineStore.subscribe, offlineStore.getSnapshot);
  const libraries = downloadedLibraries(state);

  useEffect(() => {
    if (downloadsAvailable()) offlineStore.load().catch(() => {});
  }, []);

  if (libraries.length === 0) return null;
  return (
    <section className="liner-saved" aria-label="Downloaded music">
      <div className="liner-heading">Downloaded music</div>
      <ul>
        {libraries.map((library, i) => (
          <li key={library.connection} className="liner-row liner-saved-row">
            <span className="liner-row-number">{trackNumber(firstNumber + i)}</span>
            <button
              className="liner-saved-play"
              onClick={() => {
                openOffline(library.serverUrl, library.username);
                navigate("/playlists", { replace: true });
              }}
            >
              <span className="liner-saved-name">Listen offline · {library.username}</span>
              <span className="liner-saved-url">
                {library.songCount === 1 ? "1 song" : `${library.songCount} songs`} · {library.serverUrl}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default OfflineTracks;
