import React, { useMemo } from "react";
import type { OfflineState } from "../../services/offlineStore";
import type { OfflineLibrary } from "../../utils/offlineIndex";
import { downloadedPlaylists } from "../../utils/offlineSelectors";
import { localCoverImage } from "../../utils/localCoverImage";
import { DEFAULT_ALBUM_ART } from "../../utils/defaultArt";
import { songCount } from "../../utils/songCount";

interface OfflineShelfProps {
  state: OfflineState;
  library: OfflineLibrary | undefined;
  onOpen: (playlistId: string) => void;
}

/** Downloaded playlists as a row of covers that scrolls sideways. */
const OfflineShelf: React.FC<OfflineShelfProps> = ({ state, library, onOpen }) => {
  const playlists = useMemo(() => downloadedPlaylists(state, library), [state, library]);
  if (!playlists.length) return null;
  return (
    <ul className="offline-shelf" aria-label="Downloaded playlists">
      {playlists.map(({ playlist, songCount: count }) => (
        <li key={playlist.id}>
          <button className="offline-shelf-item" onClick={() => onOpen(playlist.id)}>
            <img
              className="offline-shelf-art"
              src={localCoverImage(state, library, playlist.coverArt)}
              alt=""
              onError={(e) => ((e.target as HTMLImageElement).src = DEFAULT_ALBUM_ART)}
            />
            <span className="offline-shelf-name">{playlist.name}</span>
            <span className="offline-shelf-meta">{songCount(count)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
};

export default OfflineShelf;
