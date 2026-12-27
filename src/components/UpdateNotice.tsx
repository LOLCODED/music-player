import React from "react";
import { Link } from "react-router-dom";
import { useUpdates } from "../contexts/UpdatesContext";
import { describeUpdates } from "../utils/updateView";

interface UpdateNoticeProps {
  className?: string;
}

const UpdateNotice: React.FC<UpdateNoticeProps> = ({ className = "" }) => {
  const { state } = useUpdates();
  const { notice, version } = describeUpdates(state);
  if (!notice) return null;
  return (
    <Link to="/updates" className={`update-notice ${className}`}>
      <span>{notice}</span>
      <span className="update-notice-version">{version}</span>
    </Link>
  );
};

export default UpdateNotice;
