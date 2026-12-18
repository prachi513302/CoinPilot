import { useState } from "react";
import { Link } from "react-router-dom";

import { saveReport, type SaveReportInput } from "../services/reportService";

interface SaveReportButtonProps {
  buildInput: () => SaveReportInput;
  resetKey: string;
}

export function SaveReportButton({
  buildInput,
  resetKey,
}: SaveReportButtonProps) {
  const [state, setState] = useState<{
    key: string;
    saving: boolean;
    savedId: string | null;
    error: string | null;
  }>({
    key: resetKey,
    saving: false,
    savedId: null,
    error: null,
  });

  const activeSavedId = state.key === resetKey ? state.savedId : null;
  const activeError = state.key === resetKey ? state.error : null;
  const activeSaving = state.key === resetKey ? state.saving : false;

  const handleSave = async () => {
    if (activeSaving || activeSavedId) return;

    try {
      setState({
        key: resetKey,
        saving: true,
        savedId: null,
        error: null,
      });
      const saved = await saveReport(buildInput());
      setState({
        key: resetKey,
        saving: false,
        savedId: saved._id,
        error: null,
      });
    } catch (err) {
      setState({
        key: resetKey,
        saving: false,
        savedId: null,
        error: err instanceof Error ? err.message : "Unable to save report.",
      });
    }
  };

  return (
    <div className="cp-save-report-wrap">
      {activeSavedId ? (
        <div className="cp-save-success" role="status">
          <span className="cp-badge">Saved</span>
          <Link to={`/reports/${activeSavedId}`} className="cp-inline-link">
            Open Saved Report
          </Link>
        </div>
      ) : (
        <button
          type="button"
          className="cp-ghost-btn cp-btn-sm"
          onClick={() => void handleSave()}
          disabled={activeSaving}
        >
          {activeSaving ? "Saving..." : "Save Report"}
        </button>
      )}
      {activeError && (
        <span className="error-message" style={{ fontSize: 12 }} role="alert">
          {activeError}
        </span>
      )}
    </div>
  );
}
