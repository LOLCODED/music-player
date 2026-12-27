import React, { useEffect, useState } from "react";
import MacSteps from "../components/MacSteps";
import PageTitle from "../components/PageTitle";
import { useUpdates } from "../contexts/UpdatesContext";
import type { UpdateAction } from "../types/updates";
import { trackNumber } from "../utils/trackNumber";
import { describeUpdates, updateRows, type UpdateRow, type UpdateView } from "../utils/updateView";

interface HeroProps {
  view: UpdateView;
  busy: boolean;
  error: string | null;
  onAction: (action: UpdateAction) => void;
  onCheck: () => void;
}

const Hero: React.FC<HeroProps> = ({ view, busy, error, onAction, onCheck }) => {
  const { action } = view;
  return (
    <>
      <div className="update-hero">
        <div className="update-version">{view.version}</div>
        <div className="update-summary" role="status">
          <strong>{view.title}</strong>
          <span>{view.detail}</span>
        </div>
      </div>
      <div className="update-action">
        {action ? (
          <button className="btn btn-primary" disabled={busy} onClick={() => onAction(action.run)}>
            {busy ? "Working…" : action.label}
          </button>
        ) : (
          <button className="btn btn-primary" disabled={busy} onClick={onCheck}>
            {busy ? "Checking…" : "Check again"}
          </button>
        )}
        {action && <span>{action.hint}</span>}
      </div>
      {error && <p className="update-error" role="alert">{error}</p>}
    </>
  );
};

const Head: React.FC<{ children: React.ReactNode; aside?: string }> = ({ children, aside }) => (
  <div className="update-row is-head">
    <span className="update-row-num">#</span>
    <span className="update-row-text">{children}</span>
    {aside && <span>{aside}</span>}
  </div>
);

const Place: React.FC<{ row: UpdateRow; index: number; busy: boolean; onAction: (action: UpdateAction) => void }> = ({
  row, index, busy, onAction,
}) => (
  <div className="update-row">
    <span className="update-row-num">{trackNumber(index)}</span>
    <span className="update-row-text">
      {row.label}
      {row.hint && <small>{row.hint}</small>}
    </span>
    <span className="update-row-version">
      {row.from && <>{row.from} → </>}
      <strong>{row.version}</strong>
    </span>
    {row.action && (
      <button className="settings-pill" disabled={busy} onClick={() => onAction(row.action!.run)}>
        {row.action.label}
      </button>
    )}
  </div>
);

const UpdatesPage: React.FC = () => {
  const { state, busy, error, checkNow, run } = useUpdates();
  const [showMacSteps, setShowMacSteps] = useState(false);
  const view = describeUpdates(state);

  useEffect(() => {
    void checkNow();
    // Once per visit: checkNow changes identity as results come in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAction = (action: UpdateAction) => {
    if (action === "macSteps") setShowMacSteps(true);
    else void run(action);
  };

  return (
    <div className="page">
      <div className="page-header">
        <span className="page-header-title update-header-title desktop-only">Updates</span>
        <PageTitle title="Updates" />
      </div>
      <div className="settings-body update-body">
        <Hero view={view} busy={busy} error={error} onAction={handleAction} onCheck={() => void checkNow()} />
        {showMacSteps && <MacSteps />}
        <Head aside="Version">Where</Head>
        {updateRows(state).map((row, index) => (
          <Place key={row.label} row={row} index={index} busy={busy} onAction={handleAction} />
        ))}
        {view.notes.length > 0 && <Head>New in this version</Head>}
        {view.notes.map((note, index) => (
          <div className="update-row" key={note}>
            <span className="update-row-num">{trackNumber(index)}</span>
            <span className="update-row-text">{note}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default UpdatesPage;
