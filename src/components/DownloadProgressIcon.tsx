import React from "react";

const RADIUS = 7;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** A ring that fills as a download progresses; spins while the size isn't known yet. */
const DownloadProgressIcon: React.FC<{ progress: number; size?: number }> = ({ progress, size = 14 }) => (
  <svg
    className={`download-progress${progress > 0 ? "" : " is-waiting"}`}
    width={size}
    height={size}
    viewBox="0 0 18 18"
    aria-hidden="true"
  >
    <circle cx="9" cy="9" r={RADIUS} className="download-progress-track" />
    <circle
      cx="9"
      cy="9"
      r={RADIUS}
      className="download-progress-fill"
      strokeDasharray={CIRCUMFERENCE}
      strokeDashoffset={CIRCUMFERENCE * (1 - (progress > 0 ? progress : 0.25))}
    />
  </svg>
);

export default DownloadProgressIcon;
