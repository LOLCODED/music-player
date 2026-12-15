import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, Shuffle } from "lucide-react";
import { useOfflineLibrary } from "../contexts/DownloadsContext";
import { useMusicPlayer } from "../contexts/MusicPlayerContext";
import { downloadedAlbums, downloadedSongs, libraryBytes } from "../utils/offlineSelectors";
import type { SubsonicSong } from "../types/subsonic";
import { formatBytes } from "../utils/formatBytes";
import { songCount } from "../utils/songCount";
import { wantsShuffleOnOpen } from "../utils/offlineNavigation";
import PageTitle from "../components/PageTitle";
import OfflineShelf from "../components/offline/OfflineShelf";

interface LibraryLink {
  label: string;
  count?: number;
  to: string;
}

function useShuffleAll(songs: SubsonicSong[]) {
  const { playSong, shuffle, toggleShuffle } = useMusicPlayer();
  return useCallback(() => {
    if (!songs.length) return;
    if (!shuffle) toggleShuffle();
    playSong(songs[Math.floor(Math.random() * songs.length)], undefined, songs);
  }, [songs, shuffle, toggleShuffle, playSong]);
}

// Coming from "shuffle" on the sign-in screen: start once, then forget the request.
function useShuffleOnArrival(ready: boolean, shuffleAll: () => void) {
  const location = useLocation();
  const navigate = useNavigate();
  const done = useRef(false);
  const requested = wantsShuffleOnOpen(location.state);
  useEffect(() => {
    if (!requested || !ready || done.current) return;
    done.current = true;
    shuffleAll();
    navigate(location.pathname, { replace: true, state: null });
  }, [requested, ready, shuffleAll, navigate, location.pathname]);
}

/** What's on this iPhone: the place to start while the server can't be reached. */
const OfflineHomePage: React.FC = () => {
  const navigate = useNavigate();
  const { state, library } = useOfflineLibrary();
  const songs = useMemo(() => downloadedSongs(state, library), [state, library]);
  const links = useMemo<LibraryLink[]>(
    () => [
      { label: "Albums", count: downloadedAlbums(state, library).length, to: "/albums" },
      { label: "Songs", count: songs.length, to: "/songs" },
      { label: "Favorites", count: songs.filter((s) => s.starred).length, to: "/favorites" },
      { label: "Manage downloads", to: "/downloads" },
    ],
    [state, library, songs]
  );
  const shuffleAll = useShuffleAll(songs);
  useShuffleOnArrival(songs.length > 0, shuffleAll);

  return (
    <div className="page offline-home">
      <div className="page-header">
        <span className="page-header-title desktop-only">On this iPhone</span>
        <PageTitle title="On this iPhone" meta={`${songCount(songs.length)} · ${formatBytes(libraryBytes(state, library))}`} phoneOnly />
      </div>
      <div className="offline-home-body">
        <OfflineShelf state={state} library={library} onOpen={(id) => navigate(`/playlist/${id}`)} />
        <button className="btn btn-primary offline-home-shuffle" onClick={shuffleAll} disabled={!songs.length}>
          <Shuffle size={16} aria-hidden="true" /> Shuffle all
        </button>
        <nav className="offline-home-links" aria-label="Downloaded library">
          {links.map((link) => (
            <button key={link.to} className="offline-home-link" onClick={() => navigate(link.to)}>
              <span>{link.label}</span>
              {link.count !== undefined && <span className="offline-home-count">{link.count}</span>}
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          ))}
        </nav>
        {!songs.length && <p className="settings-hint">Nothing downloaded yet for this account.</p>}
      </div>
    </div>
  );
};

export default OfflineHomePage;
