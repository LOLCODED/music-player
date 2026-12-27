import React from "react";
import { useNavigate } from "react-router-dom";
import { useDownloads } from "../contexts/DownloadsContext";
import { useSettings } from "../contexts/SettingsContext";
import { PageAnimations, PlaybackSourceRule, PlayerPosition, StreamQuality } from "../types/settings";
import { useIsDesktop } from "../hooks/useIsDesktop";
import { LayoutDiagram } from "../components/LayoutDiagram";
import { LAYOUT_OPTIONS, FLOATER_CORNERS } from "../components/layoutOptions";
import SkinPicker from "../components/SkinPicker";
import { useUpdates } from "../contexts/UpdatesContext";
import PageTitle from "../components/PageTitle";
import ChoiceOption from "../components/ChoiceOption";

const ACCENT_COLORS = [
  { label: "Purple", value: "#8b5cf6" },
  { label: "Blue", value: "#3b82f6" },
  { label: "Cyan", value: "#06b6d4" },
  { label: "Green", value: "#22c55e" },
  { label: "Yellow", value: "#eab308" },
  { label: "Orange", value: "#f97316" },
  { label: "Red", value: "#ef4444" },
  { label: "Pink", value: "#ec4899" },
  { label: "Indigo", value: "#6366f1" },
];

const MOBILE_POSITIONS = [
  { value: "bottom", label: "Above tabs" },
  { value: "top", label: "Top" },
] as const;

const ANIMATION_OPTIONS: { value: PageAnimations; label: string }[] = [
  { value: "system", label: "System" },
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
];

const QUALITY_OPTIONS: { value: StreamQuality; label: string }[] = [
  { value: "original", label: "Original" },
  { value: "320", label: "320 kbps" },
  { value: "192", label: "192 kbps" },
  { value: "128", label: "128 kbps" },
];

interface PillGroupProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}

function PillGroup<T extends string>({ label, options, selected, onSelect }: PillGroupProps<T>) {
  return (
    <div className="settings-pill-group" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          className={`settings-pill${selected === option.value ? " is-selected" : ""}`}
          aria-pressed={selected === option.value}
          onClick={() => onSelect(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const AppearanceSection: React.FC = () => {
  const { isDarkMode, toggleTheme, accentColor, setAccentColor } = useSettings();
  return (
    <>
      <div className="settings-section-label">Appearance</div>
      <div className="settings-row">
        <span>Theme</span>
        <button className="settings-pill" style={{ minWidth: 100 }} onClick={toggleTheme}>
          {isDarkMode ? "🌙 Dark" : "☀️ Light"}
        </button>
      </div>
      <div className="settings-section-label">Accent Color</div>
      <div className="accent-swatches">
        {ACCENT_COLORS.map((c) => (
          <button
            key={c.value}
            className={`accent-swatch${accentColor === c.value ? " is-selected" : ""}`}
            title={c.label}
            aria-label={c.label}
            aria-pressed={accentColor === c.value}
            onClick={() => setAccentColor(c.value)}
            style={{ color: c.value }}
          >
            <span />
          </button>
        ))}
      </div>
    </>
  );
};

const MotionSection: React.FC = () => {
  const { pageAnimations, setPageAnimations } = useSettings();
  return (
    <>
      <div className="settings-section-label">Motion</div>
      <div className="settings-row">
        <span>Page animations</span>
        <PillGroup label="Page animations" options={ANIMATION_OPTIONS} selected={pageAnimations} onSelect={setPageAnimations} />
      </div>
      <p className="settings-hint">
        System follows Reduce Motion in your device settings. Off keeps swipe-back working, but pages change instantly.
      </p>
    </>
  );
};

const StreamingSection: React.FC = () => {
  const { wifiStreamQuality, setWifiStreamQuality, cellularStreamQuality, setCellularStreamQuality } = useSettings();
  return (
    <>
      <div className="settings-section-label">Streaming Quality</div>
      <div className="settings-field-label">Wi-Fi</div>
      <PillGroup label="Wi-Fi streaming quality" options={QUALITY_OPTIONS} selected={wifiStreamQuality} onSelect={setWifiStreamQuality} />
      <div className="settings-field-label">Cellular</div>
      <PillGroup label="Cellular streaming quality" options={QUALITY_OPTIONS} selected={cellularStreamQuality} onSelect={setCellularStreamQuality} />
      <p className="settings-hint">
        Lower quality uses less data and keeps playing on weak signal. Changes apply from the next song.
      </p>
    </>
  );
};

const PLAYBACK_SOURCE_OPTIONS: { value: PlaybackSourceRule; label: string; hint: string }[] = [
  { value: "best", label: "Best quality", hint: "The download, unless your server streams it at a higher quality." },
  { value: "device", label: "Always this iPhone", hint: "Saves data and starts instantly, at the quality it was downloaded." },
  { value: "server", label: "Server when it can be reached", hint: "Downloads are only played while offline." },
];

const PlaybackSourceChoice: React.FC = () => {
  const { playbackSource, setPlaybackSource } = useSettings();
  return (
    <>
      <div className="settings-field-label">Play downloaded songs from</div>
      <div className="choice-list" role="radiogroup" aria-label="Play downloaded songs from">
        {PLAYBACK_SOURCE_OPTIONS.map((option) => (
          <ChoiceOption
            key={option.value}
            label={option.label}
            hint={option.hint}
            selected={playbackSource === option.value}
            onSelect={() => setPlaybackSource(option.value)}
          />
        ))}
      </div>
      <p className="settings-hint">
        Tap the iPhone or cloud icon in the player to switch a song while it plays. Changes apply from the next song.
      </p>
    </>
  );
};

const DownloadsSection: React.FC = () => {
  const { downloadQuality, setDownloadQuality } = useSettings();
  const { available } = useDownloads();
  const navigate = useNavigate();
  if (!available) return null;
  return (
    <>
      <div className="settings-section-label">Downloads</div>
      <div className="settings-field-label">Default quality</div>
      <PillGroup label="Download quality" options={QUALITY_OPTIONS} selected={downloadQuality} onSelect={setDownloadQuality} />
      <p className="settings-hint">
        Picked first whenever you download. Each download still shows every quality with its size and your free space.
      </p>
      <PlaybackSourceChoice />
      <div className="settings-row">
        <span>Downloaded music</span>
        <button className="settings-pill" onClick={() => navigate("/downloads")}>
          Manage
        </button>
      </div>
    </>
  );
};

const DesktopLayoutSection: React.FC = () => {
  const { playerPosition, setPlayerPosition } = useSettings();
  const isFloaterSelected = playerPosition.startsWith("floater");
  const selectedFloaterCorner = isFloaterSelected ? playerPosition : "floater-br";

  return (
    <>
      <div className="settings-section-label">Desktop Player Layout</div>
      <p style={{ fontSize: 11, color: "var(--fg-muted)", marginBottom: 12 }}>
        Choose where the player appears on desktop.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        {LAYOUT_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            className={`settings-option-card${playerPosition === opt.value ? " is-selected" : ""}`}
            onClick={() => setPlayerPosition(opt.value)}
          >
            <LayoutDiagram layout={opt.layout} />
            <span>{opt.label}</span>
          </button>
        ))}
        <button
          className={`settings-option-card${isFloaterSelected ? " is-selected" : ""}`}
          onClick={() => setPlayerPosition(selectedFloaterCorner as PlayerPosition)}
        >
          <LayoutDiagram layout="floater" />
          <span>Floater</span>
        </button>
      </div>
      {isFloaterSelected && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: "var(--fg-muted)", marginBottom: 8 }}>Corner position</div>
          <PillGroup label="Corner position" options={FLOATER_CORNERS} selected={playerPosition} onSelect={setPlayerPosition} />
        </div>
      )}
    </>
  );
};

const VersionSection: React.FC = () => {
  const { state } = useUpdates();
  const navigate = useNavigate();
  return (
    <>
      <div className="settings-section-label">Version</div>
      <div className="settings-row">
        <span>Cascade {state.version}</span>
        <button className="settings-pill" onClick={() => navigate("/updates")}>
          Updates
        </button>
      </div>
    </>
  );
};

const SettingsPage: React.FC = () => {
  const { mobilePlayerPosition, setMobilePlayerPosition, skin } = useSettings();
  const isDesktop = useIsDesktop();

  return (
    <div className="page">
      <div className="page-header">
        <span className="page-header-title desktop-only">Settings</span>
        <PageTitle title="Settings" phoneOnly />
      </div>

      <div className="settings-body">
        <div className="settings-section-label">Skin</div>
        <SkinPicker />
        {skin === "default" ? (
          <AppearanceSection />
        ) : (
          <p className="settings-hint">This skin uses its own colors. Switch back to Default to change theme or accent.</p>
        )}
        <MotionSection />
        <StreamingSection />
        <DownloadsSection />
        {isDesktop ? (
          <DesktopLayoutSection />
        ) : (
          <>
            <div className="settings-section-label">Mini Player</div>
            <PillGroup label="Mini player position" options={MOBILE_POSITIONS} selected={mobilePlayerPosition} onSelect={setMobilePlayerPosition} />
          </>
        )}
        <VersionSection />
      </div>
    </div>
  );
};

export default SettingsPage;
