import React from "react";

const STEPS = [
  { label: "Get the new version", command: "git pull && npm ci" },
  { label: "Build it into the app", command: "npm run build && npx cap sync ios" },
  { label: "Open Xcode, pick the device, press ⌘R", command: "npx cap open ios" },
];

const MacSteps: React.FC = () => (
  <>
    <div className="update-row is-head">
      <span className="update-row-num">#</span>
      <span className="update-row-text">On your Mac, in the music-player folder</span>
    </div>
    {STEPS.map(({ label, command }, index) => (
      <div className="update-row" key={command}>
        <span className="update-row-num">{String(index + 1).padStart(2, "0")}</span>
        <span className="update-row-text">
          {label}
          <code>{command}</code>
        </span>
      </div>
    ))}
  </>
);

export default MacSteps;
