import { useState } from "react";
import { Modal, Spinner } from "../ui";
import { IconUndo } from "../ui/Icons";

export default function ManualReturnModal({ item, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const submit = (event) => {
    event.preventDefault();
    const value = reason.trim();
    if (value.length < 5) {
      setError("Enter a reason of at least 5 characters.");
      return;
    }
    onConfirm(value);
  };

  return (
    <Modal title={`Mark ${item.name} as returned?`} onClose={busy ? undefined : onClose}>
      <form onSubmit={submit} noValidate>
        <p>
          This clears the loan held by {item.borrowedByName || "the borrower"}, records a return, and notifies them. Only do this after confirming the item is physically back in Box {item.boxNumber}.
        </p>
        <div className="field mt-16">
          <label htmlFor="manual-return-reason">Reason for manual return</label>
          <textarea
            id="manual-return-reason"
            className={`textarea${error ? " invalid" : ""}`}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError("");
            }}
            maxLength={500}
            required
            autoFocus
            placeholder="For example: staff verified the equipment was returned to the box."
          />
          {error && <span className="field-error">{error}</span>}
        </div>
        <div className="modal-actions">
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