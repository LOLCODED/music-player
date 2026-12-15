import React, { useState } from "react";
import { WifiOff } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useServerReachability } from "../hooks/useServerReachability";

/** Says the library is limited to downloads while the server is unreachable, with a way to retry. */
const OfflineBanner: React.FC = () => {
  const { isOffline, reconnect, canReconnect, logout } = useAuth();
  const [retrying, setRetrying] = useState(false);
  const [stillOffline, setStillOffline] = useState(false);
  useServerReachability();

  if (!isOffline) return null;

  const retry = async () => {
    setRetrying(true);
    setStillOffline(!(await reconnect()));
    setRetrying(false);
  };

  return (
    <div className="offline-banner" role="status">
      <WifiOff size={14} aria-hidden="true" />
      <span className="offline-banner-text">
        {stillOffline ? "Still can't reach your server" : "Offline · showing downloaded music"}
      </span>
      {canReconnect ? (
        <button className="offline-banner-retry" onClick={retry} disabled={retrying}>
          {retrying ? "Connecting…" : "Retry"}
        </button>
      ) : (
        <button className="offline-banner-retry" onClick={logout}>
          Sign in
        </button>
      )}
    </div>
  );
};

export default OfflineBanner;
