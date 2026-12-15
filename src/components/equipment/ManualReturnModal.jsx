import { useState } from "react";
import { Modal, Spinner } from "../ui";
import { IconUndo } from "../ui/Icons";

const QUICK_REASONS = [
  "Verified in box",
  "RFID scan missed",
  "Returned to staff",
];

export default function ManualReturnModal({ item, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const submit = (event) => {
    event.preventDefault();
    const value = reason.trim();
    if (value.length < 5) {
      setError("Enter at least 5 characters.");
      return;
    }
    onConfirm(value);
  };

  const bayCode = `BOX ${String(item.boxNumber || 0).padStart(2, "0")}`;

  return (
    <Modal title="Force return item?" subtitle={item.name} onClose={busy ? undefined : onClose}>
      <form className="mr-form" onSubmit={submit} noValidate>
        <div className="mr-summary">
          <span className="box-bay-code mono">{bayCode}</span>
          <span className="mr-borrower">
            With <strong>{item.borrowedByName || "Unknown"}</strong>
          </span>
          <span className="mr-check">Confirm item is in box</span>
        </div>

        <div className="field">
          <label htmlFor="manual-return-reason">Reason</label>
          <div className="mr-quick-row">
            {QUICK_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`mr-quick-chip${reason === preset ? " active" : ""}`}
                onClick={() => {
                  setReason(preset);
                  setError("");
                }}
              >
                {preset}
              </button>
            ))}
          </div>
          <textarea
            id="manual-return-reason"
            className={`textarea mr-textarea${error ? " invalid" : ""}`}
            rows={2}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError("");
            }}
            maxLength={500}
            required
            autoFocus
            placeholder="Or type a short reason…"
          />
          {error && <span className="field-error">{error}</span>}
        </div>

        <div className="modal-actions eq-modal-footer">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-amber" disabled={busy}>
            {busy ? <Spinner sm /> : <IconUndo size={16} />}
            Mark returned
          </button>
        </div>
      </form>
    </Modal>
  );
}