import React from "react";
import { formatBytes } from "../utils/formatBytes";

interface StorageBarProps {
  total: number;
  available: number;
  downloads: number;
  // A download about to start, drawn out of the free space.
  pending?: number;
}

const percent = (part: number, total: number) => `${Math.max(0, Math.min((part / total) * 100, 100))}%`;

/** The phone's storage: other apps, Cascade's downloads, what's about to download, and what's free. */
const StorageBar: React.FC<StorageBarProps> = ({ total, available, downloads, pending = 0 }) => {
  if (total <= 0) return null;
  const other = Math.max(total - available - downloads, 0);
  const incoming = Math.min(pending, available);
  return (
    <div className="storage">
      <div className="storage-bar" role="img" aria-label={`${formatBytes(available)} free of ${formatBytes(total)}`}>
        <span className="storage-bar-other" style={{ width: percent(other, total) }} />
        <span className="storage-bar-downloads" style={{ width: percent(downloads, total) }} />
        {incoming > 0 && <span className="storage-bar-pending" style={{ width: percent(incoming, total) }} />}
      </div>
      <div className="storage-legend">
        <span><i className="storage-dot storage-bar-downloads" />Downloads {formatBytes(downloads)}</span>
        {pending > 0 && <span><i className="storage-dot storage-bar-pending" />This download {formatBytes(pending)}</span>}
        <span><i className="storage-dot storage-dot-free" />Free {formatBytes(Math.max(available - pending, 0))} of {formatBytes(total)}</span>
      </div>
    </div>
  );
};

export default StorageBar;
