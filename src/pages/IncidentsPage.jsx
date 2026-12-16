import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useIncidents } from "../hooks/useIncidents";
import { useEvidenceImage } from "../hooks/useEvidenceImage";
import { useSurveillanceSegments } from "../hooks/useSurveillance";
import { useEquipment, useUsers } from "../hooks/useData";
import { useToast } from "../context/ToastContext";
import { saveIncidentReview, archiveIncident, archiveAllIncidents } from "../services/incidentService";
import { setEquipmentStatus, restrictBoxes } from "../services/equipmentService";
import { logAlert } from "../services/alertService";
import { friendlyError } from "../services/errors";
import { codeLabel, formatDateTime, fullName } from "../utils/loan";
import { INCIDENT_KIND, incidentCodeLabel, severityForCode } from "../utils/incidents";
import { EQUIPMENT_STATUS, INCIDENT_SEVERITY, INCIDENT_STATUS, INCIDENT_STATUS_OPTIONS } from "../config/operations";
import { ConfirmDialog, DetailRow, EmptyState, ErrorCard, Modal, PageLoading, Spinner } from "../components/ui";
import { IconClock, IconEdit, IconPlus, IconSearch, IconShield, IconTrash, IconUndo } from "../components/ui/Icons";

const STATUS_CLASS = {
  [INCIDENT_STATUS.NEW]: "pill-due-soon",
  [INCIDENT_STATUS.UNDER_REVIEW]: "pill-borrowed",
  [INCIDENT_STATUS.ESCALATED]: "pill-overdue",
  [INCIDENT_STATUS.RESOLVED]: "pill-available",
  [INCIDENT_STATUS.DISMISSED]: "pill-outline",
};

const SEVERITY_CLASS = {
  [INCIDENT_SEVERITY.CRITICAL]: "pill-overdue",
  [INCIDENT_SEVERITY.HIGH]: "pill-due-soon",
  [INCIDENT_SEVERITY.MEDIUM]: "pill-borrowed",
  [INCIDENT_SEVERITY.LOW]: "pill-outline",
  [INCIDENT_SEVERITY.SYSTEM]: "pill-dark",
};

const STATUS_FILTERS = [
  { value: "open", label: "Open" },
  { value: "all", label: "All" },
  { value: INCIDENT_STATUS.NEW, label: "New" },
  { value: INCIDENT_STATUS.UNDER_REVIEW, label: "Under review" },
  { value: INCIDENT_STATUS.ESCALATED, label: "Escalated" },
  { value: INCIDENT_STATUS.RESOLVED, label: "Resolved" },
  { value: "archived", label: "Archived" },
];

const isOpen = (incident) => {
  if (incident.archived) return false;
  const status = incident.review?.status || INCIDENT_STATUS.NEW;
  return status === INCIDENT_STATUS.NEW ||
    status === INCIDENT_STATUS.UNDER_REVIEW ||
    status === INCIDENT_STATUS.ESCALATED;
};

export default function IncidentsPage() {
  const toast = useToast();
  const [txnLimit, setTxnLimit] = useState(500);
  const { incidents, loading, error, hasMoreTransactions } = useIncidents(txnLimit);
  const { docs: equipment } = useEquipment();
  const { docs: users } = useUsers();
  const [statusFilter, setStatusFilter] = useState("open");
  const [search, setSearch] = useState("");
  const [reviewing, setReviewing] = useState(null);
  const [photoView, setPhotoView] = useState(null);
  const [logging, setLogging] = useState(false);
  const [restricting, setRestricting] = useState(false);
  const [busyKey, setBusyKey] = useState(null);
  const [flushing, setFlushing] = useState(false);

  const counts = useMemo(() => {
    const base = {
      open: 0,
      archived: 0,
      [INCIDENT_STATUS.NEW]: 0,
      [INCIDENT_STATUS.UNDER_REVIEW]: 0,
      [INCIDENT_STATUS.ESCALATED]: 0,
      [INCIDENT_STATUS.RESOLVED]: 0,
      [INCIDENT_STATUS.DISMISSED]: 0,
    };
    incidents.forEach((incident) => {
      const status = incident.review?.status || INCIDENT_STATUS.NEW;
      base[status] += 1;
      if (incident.archived) base.archived += 1;
      if (isOpen(incident)) base.open += 1;
    });
    return base;
  }, [incidents]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.filter((incident) => {
      const status = incident.review?.status || INCIDENT_STATUS.NEW;
      if (statusFilter === "open" && !isOpen(incident)) return false;
      if (statusFilter === "archived" && !incident.archived) return false;
      if (statusFilter !== "open" && statusFilter !== "archived" && statusFilter !== "all") {
        if (incident.archived || status !== statusFilter) return false;
      }
      if (q && !`${incident.title} ${incident.userName} ${incident.note} ${incident.eventLabel} box ${incident.boxNumber}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [incidents, statusFilter, search]);

  const activeCount = incidents.filter((incident) => !incident.archived).length;

  const restrictableBoxIds = useMemo(() => {
    const ids = new Set();
    incidents.forEach((incident) => {
      if (incident.archived || !incident.equipmentId) return;
      const severity = severityForCode(incident.code);
      if (severity !== INCIDENT_SEVERITY.HIGH && severity !== INCIDENT_SEVERITY.CRITICAL) return;
      const box = equipment.find((item) => item.id === incident.equipmentId);
      if (box && box.status === EQUIPMENT_STATUS.AVAILABLE) ids.add(box.id);
    });
    return [...ids];
  }, [incidents, equipment]);

  const runArchive = async (incident, archived) => {
    setBusyKey(incident.key);
    try {
      await archiveIncident(incident, archived);
      toast.success(archived ? "Incident archived." : "Incident restored.");
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusyKey(null);
    }
  };

  const flush = async () => {
    setBusyKey("flush");
    try {
      const count = await archiveAllIncidents(
        incidents.filter((incident) => !incident.archived),
        true,
      );
      toast.success(`Archived ${count} incident${count === 1 ? "" : "s"}.`);
      setFlushing(false);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusyKey(null);
    }
  };

  const restrictAffected = async () => {    setBusyKey("restrict");
    try {
      const count = await restrictBoxes(
        restrictableBoxIds,
        "Affected boxes restricted after high/critical security incidents.",
      );
      toast.success(`Restricted ${count} box${count === 1 ? "" : "es"} pending review.`);
      setRestricting(false);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        <button
          className="btn btn-outline"
          onClick={() => setLogging(true)}
          disabled={equipment.length === 0}
        >
          <IconPlus size={18} />
          Log incident
        </button>
        <button
          className="btn btn-amber"
          onClick={() => setRestricting(true)}
          disabled={restrictableBoxIds.length === 0 || busyKey === "restrict"}
        >
          <IconShield size={18} />
          Restrict boxes ({restrictableBoxIds.length})
        </button>
        <button
          className="btn btn-danger"
          onClick={() => setFlushing(true)}
          disabled={activeCount === 0 || busyKey === "flush"}
        >
          <IconTrash size={18} />
          Archive all
        </button>
      </div>

      <div className="card-muted mb-16">
        Incidents come from unauthorized box changes logged by the tower and from camera-service events. Reviews and
        archive flags are stored separately, so the original transactions and evidence are never rewritten. Archive-all
        hides active incidents without deleting evidence. This view reads the latest 500 transaction events.
      </div>

      <div className="toolbar incidents-toolbar">
        <div className="input-wrap search">
          <input className="input" placeholder="Search box, borrower, note…" value={search} onChange={(event) => setSearch(event.target.value)} />
          <span className="eye" style={{ pointerEvents: "none" }}>
            <IconSearch />
          </span>
        </div>
        <select className="select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Incident status">
          {STATUS_FILTERS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
              {value === "open" ? ` (${counts.open})` : ""}
              {value === "archived" ? ` (${counts.archived})` : ""}
            </option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<IconShield size={24} />}
          title={incidents.length === 0 ? "No incidents recorded" : "No incidents match these filters"}
          hint={incidents.length === 0 ? "Unauthorized box changes from the tower will appear here with their camera evidence when available." : "Try a different status, source or search."}
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Incident</th>
                <th>Box</th>
                <th>Borrower</th>
                <th>Source</th>
                <th>Severity</th>
                <th>Review</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((incident) => {
                const status = incident.review?.status || INCIDENT_STATUS.NEW;
                return (
                  <tr key={incident.key}>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(incident.occurredAt)}</td>
                    <td>
                      <div className="title">{incidentCodeLabel(incident.code)}</div>
                      <div className="meta">{incident.note || "No additional note"}</div>
                      {incident.photoAvailable ? (
                        <div className="meta">Camera photo attached</div>
                      ) : incident.cameraEventId ? (
                        <div className="meta">Camera event linked · no photo</div>
                      ) : incident.captureStatus === "PENDING" ? (
                        <div className="meta">Waiting for camera event…</div>
                      ) : (
                        <div className="meta danger-text">No camera event linked</div>
                      )}
                      {!incident.photoAvailable && incident.captureStatus && incident.captureStatus !== "NOT_REQUIRED" && (
                        <div className={`meta${incident.captureStatus === "FAILED" ? " danger-text" : ""}`}>
                          {incident.captureReason || (incident.captureStatus === "PENDING" ? "Waiting for camera evidence." : "The camera snapshot could not be uploaded.")}
                        </div>
                      )}
                    </td>
                    <td>{incident.boxNumber ? `Box ${incident.boxNumber}` : "—"}</td>
                    <td>
                      {incident.uid ? (
                        <Link to={`/borrowers/${incident.uid}`}>{incident.userName || incident.uid}</Link>
                      ) : incident.userName ? incident.userName : <span className="muted">Unknown</span>}
                    </td>
                    <td className="muted">{incident.kind === INCIDENT_KIND.CAMERA ? "Camera" : "Tower"}</td>
                    <td>
                      <span className={`pill ${SEVERITY_CLASS[severityForCode(incident.code)] || "pill-outline"}`}>
                        {severityForCode(incident.code)}
                      </span>
                    </td>
                    <td>
                      <span className={`pill ${STATUS_CLASS[status] || "pill-outline"}`}>{status.replaceAll("_", " ")}</span>
                      {incident.archived && <span className="pill pill-outline" style={{ marginLeft: 6 }}>Archived</span>}
                      {incident.review?.assignedAdminEmail ? (
                        <div className="meta">Assigned: {incident.review.assignedAdminEmail}</div>
                      ) : null}
                      {incident.review?.note ? <div className="meta">{incident.review.note}</div> : null}
                    </td>
                    <td>
                      <div className="actions">
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => setPhotoView(incident)}
                        >
                          View photo
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => runArchive(incident, !incident.archived)}
                          disabled={busyKey === incident.key}
                        >
                          {incident.archived ? <IconUndo size={16} /> : <IconTrash size={16} />}
                          {incident.archived ? "Restore" : "Archive"}
                        </button>
                        <button className="btn btn-primary btn-sm" onClick={() => setReviewing(incident)}>
                          <IconEdit size={16} />
                          Review
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {hasMoreTransactions && (
        <div className="mt-16" style={{ textAlign: "center" }}>
          <button className="btn btn-outline" onClick={() => setTxnLimit((value) => value + 500)}>
            Load 500 more incidents
          </button>
        </div>
      )}

      {restricting && (
        <ConfirmDialog
          title={`Restrict ${restrictableBoxIds.length} box${restrictableBoxIds.length === 1 ? "" : "es"}?`}
          message="Affected boxes with high/critical incidents will be set to Maintenance until an administrator verifies them. Borrowed boxes are not changed."
          confirmLabel="Restrict boxes"
          danger
          busy={busyKey === "restrict"}
          onClose={() => setRestricting(false)}
          onConfirm={restrictAffected}
        />
      )}
      {flushing && (
        <ConfirmDialog
          title="Archive all active incidents?"
          message={`This archives ${activeCount} active incident${activeCount === 1 ? "" : "s"} and hides them from the Open list. The original transaction and camera evidence are kept and can be restored from the Archived filter.`}
          confirmLabel="Archive all"
          danger
          busy={busyKey === "flush"}
          onClose={() => setFlushing(false)}
          onConfirm={flush}
        />
      )}
      {logging && (
        <LogIncidentModal
          equipment={equipment}
          users={users}
          busy={busyKey === "log"}
          onClose={() => setLogging(false)}
          onSubmit={async (data) => {
            setBusyKey("log");
            try {
              await logAlert(data);
              toast.success("Incident logged.");
              setLogging(false);
            } catch (err) {
              toast.error(friendlyError(err));
            } finally {
              setBusyKey(null);
            }
          }}
        />
      )}
      {reviewing && (
        <ReviewModal
          incident={reviewing}
          equipment={equipment.find((item) => item.id === reviewing.equipmentId) || null}
          onClose={() => setReviewing(null)}
          onSaved={(message) => {
            toast.success(message);
            setReviewing(null);
          }}
          onError={(err) => toast.error(friendlyError(err))}
        />
      )}
      {photoView && (
        <IncidentPhotoModal incident={photoView} onClose={() => setPhotoView(null)} />
      )}
    </>
  );
}

function IncidentPhotoModal({ incident, onClose }) {
  const evidence = useEvidenceImage(incident.photoAvailable ? incident.cameraEventId : "");
  const cameraEventMissing = !incident.cameraEventId;
  return (
    <Modal
      title="Incident photo"
      subtitle={`${incidentCodeLabel(incident.code)} - ${formatDateTime(incident.occurredAt)}`}
      width={760}
      onClose={onClose}
    >
      {incident.photoAvailable && !cameraEventMissing ? (
        evidence.error ? (
          <div className="card-error">
            <strong>Photo unavailable.</strong> {incident.captureReason || evidence.error.message}
          </div>
        ) : evidence.loading || !evidence.src ? (
          <div className="card-muted inline"><Spinner sm /> Loading camera evidence...</div>
        ) : (
          <img
            className="violation-photo"
            src={evidence.src}
            alt={`Incident evidence${incident.boxNumber ? ` for Box ${incident.boxNumber}` : ""}`}
          />
        )
      ) : (
        <div className="card-muted">
          <strong>Photo unavailable.</strong>{" "}
          {incident.captureReason ||
            (incident.captureStatus === "PENDING"
              ? "Waiting for camera evidence from the monitor."
              : "No camera snapshot is attached to this alert (camera service offline or event not captured).")}
        </div>
      )}
      {incident.note ? <div className="card-muted mt-12">{incident.note}</div> : null}
    </Modal>
  );
}

function LogIncidentModal({ equipment, users, busy, onClose, onSubmit }) {
  const [equipmentId, setEquipmentId] = useState(equipment[0]?.id || "");
  const [uid, setUid] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const submit = (event) => {
    event.preventDefault();
    const selected = equipment.find((item) => item.id === equipmentId);
    if (!selected) {
      setError("Choose the box the item was taken from.");
      return;
    }
    onSubmit({ equipment: selected, user: users.find((user) => user.uid === uid) || null, note });
  };

  return (
    <Modal
      title="Log a security incident"
      subtitle="Writes an 'alert' transaction — the same record the tower produces when a sensor trips outside a valid RFID session."
      onClose={busy ? undefined : onClose}
    >
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label>Box</label>
          <select className="select" value={equipmentId} onChange={(event) => setEquipmentId(event.target.value)}>
            {equipment.map((item) => (
              <option key={item.id} value={item.id}>
                Box {item.boxNumber} · {item.name}
              </option>
            ))}
          </select>
          {error && <span className="field-error">{error}</span>}
        </div>
        <div className="field">
          <label>Borrower (if identified)</label>
          <select className="select" value={uid} onChange={(event) => setUid(event.target.value)}>
            <option value="">Unknown / no active session</option>
            {users.map((user) => (
              <option key={user.uid} value={user.uid}>
                {fullName(user)} — {user.email}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Note</label>
          <textarea
            className="textarea"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="What happened? e.g. staff saw an item missing from Box 2."
          />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy || equipment.length === 0}>
            {busy ? <Spinner sm light /> : "Log incident"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReviewModal({ incident, equipment, onClose, onSaved, onError }) {
  const [status, setStatus] = useState(incident.review?.status || INCIDENT_STATUS.UNDER_REVIEW);
  const [note, setNote] = useState(incident.review?.note || "");
  const [assignToMe, setAssignToMe] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [boxBusy, setBoxBusy] = useState(false);
  const evidence = useEvidenceImage(incident.photoAvailable ? incident.cameraEventId : "");
  const severity = severityForCode(incident.code);
  const incidentDate = useMemo(() => {
    const d = new Date(incident.occurredAt);
    const offset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - offset).toISOString().slice(0, 10);
  }, [incident.occurredAt]);
  const { docs: segments } = useSurveillanceSegments(incidentDate);
  const incidentHour = new Date(incident.occurredAt).getHours();
  const videoSegment = segments.find((segment) => new Date(segment.hourStart).getHours() === incidentHour);
  const videoOffset = videoSegment
    ? Math.max(0, Math.floor((incident.occurredAt - videoSegment.hourStart) / 1000))
    : 0;
  const videoPlayable = Boolean(videoSegment?.playbackUrl || videoSegment?.localUrl);

  const changeBoxStatus = async (nextStatus) => {
    if (!equipment) return;
    setBoxBusy(true);
    try {
      const reason = note.trim() || `Incident review: ${incidentCodeLabel(incident.code)}`;
      await setEquipmentStatus(equipment.id, nextStatus, reason);
      onSaved(nextStatus === EQUIPMENT_STATUS.MAINTENANCE ? "Box restricted pending review." : "Box restored to available.");
    } catch (err) {
      onError(err);
    } finally {
      setBoxBusy(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (status === INCIDENT_STATUS.DISMISSED && note.trim().length < 5) {
      setError("A dismissal reason of at least 5 characters is required.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await saveIncidentReview({ incident, status, note, assignToMe });
      onSaved("Incident review saved.");
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Review incident"
      subtitle={`${incidentCodeLabel(incident.code)} · ${formatDateTime(incident.occurredAt)}`}
      width={820}
      onClose={busy ? undefined : onClose}
    >
      <div className="grid-2" style={{ gap: 12, gridTemplateColumns: "1fr 1fr" }}>
        <DetailRow label="Code" value={<span className="mono">{incident.code || "—"}</span>} />
        <DetailRow label="Severity" value={severity} />
        <DetailRow label="Expected / actual box" value={`${incident.expectedBoxNumber || "—"} / ${incident.actualBoxNumber || incident.boxNumber || "—"}`} />
        <DetailRow label="Affected compartments" value={incident.affectedBoxes || incident.boxNumber || "—"} />
        <DetailRow label="Account blocked" value={incident.accountBlocked ? "Yes (automatic)" : "No"} />
        <DetailRow label="Resolution status" value={codeLabel(incident.review?.status || incident.resolutionStatus || "NEW")} />
        <DetailRow label="Source" value={incident.kind === INCIDENT_KIND.CAMERA ? "Camera" : "Tower"} />
        <DetailRow label="Borrower" value={incident.userName || incident.uid || "Unknown"} />
        <DetailRow label="Item" value={incident.itemId || incident.equipmentName || "—"} />
        <DetailRow label="Item tag" value={<span className="mono">{incident.itemTagUid || "—"}</span>} />
        <DetailRow label="RFID" value={incident.rfidUidMasked || "—"} />
        <DetailRow label="Transaction" value={<span className="mono">{incident.transactionId || "—"}</span>} />
        <DetailRow label="Device" value={incident.deviceId || "—"} />
        <DetailRow label="Record id" value={<span className="mono">{incident.sourceId}</span>} />
        <DetailRow label="Correlation id" value={<span className="mono">{incident.correlationId || "—"}</span>} />
        <DetailRow label="Capture" value={incident.photoAvailable ? "Photo available" : incident.captureStatus || "No photo"} />
        <DetailRow label="Assigned to" value={incident.review?.assignedAdminEmail || "Unassigned"} />
      </div>

      {equipment ? (
        <div className="card-muted mt-16">
          <div className="inline">
            <strong>Box {equipment.boxNumber} · {equipment.name}</strong>
            <span className="pill pill-outline">Status: {equipment.status}</span>
          </div>
          <div className="inline mt-8">
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={boxBusy || equipment.status === EQUIPMENT_STATUS.BORROWED || equipment.status === EQUIPMENT_STATUS.MAINTENANCE}
              onClick={() => changeBoxStatus(EQUIPMENT_STATUS.MAINTENANCE)}
            >
              Restrict box
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={boxBusy || equipment.status === EQUIPMENT_STATUS.BORROWED || equipment.status === EQUIPMENT_STATUS.AVAILABLE}
              onClick={() => changeBoxStatus(EQUIPMENT_STATUS.AVAILABLE)}
            >
              Restore box
            </button>
            {equipment.status === EQUIPMENT_STATUS.BORROWED && (
              <span className="meta">Return the item before changing the box status.</span>
            )}
          </div>
        </div>
      ) : null}

      <div className="stack mt-16">
        <div className="section-title">Evidence</div>
        {incident.photoAvailable && incident.cameraEventId ? (
          evidence.error ? (
            <div className="card-error">
              <strong>Photo unavailable.</strong> {incident.captureReason || evidence.error.message}
            </div>
          ) : evidence.loading || !evidence.src ? (
            <div className="card-muted inline"><Spinner sm /> Loading camera evidence…</div>
          ) : (
            <img
              className="violation-photo"
              src={evidence.src}
              alt={`Incident evidence${incident.boxNumber ? ` for Box ${incident.boxNumber}` : ""}`}
            />
          )
        ) : (
          <div className="card-muted">
            No camera photo is attached to this incident.
            {incident.captureReason ? ` ${incident.captureReason}` : ""}
          </div>
        )}
        {incident.note ? <div className="card-muted"><strong>Incident note:</strong> {incident.note}</div> : null}
      </div>

      <div className="stack mt-16">
        <div className="section-title">Surveillance video</div>
        {videoPlayable ? (
          <Link
            className="btn btn-outline btn-sm"
            to={`/surveillance?date=${incidentDate}&hour=${incidentHour}&t=${videoOffset}`}
          >
            Open video at incident time ({String(incidentHour).padStart(2, "0")}:{String(Math.floor(videoOffset / 60)).padStart(2, "0")})
          </Link>
        ) : (
          <div className="card-muted">
            No surveillance segment is available for {incidentDate} {String(incidentHour).padStart(2, "0")}:00.
          </div>
        )}
      </div>

      {incident.review?.reviewedAt ? (
        <div className="meta mt-16">
          Last reviewed {formatDateTime(incident.review.reviewedAt)}
          {incident.review.reviewedByEmail ? ` by ${incident.review.reviewedByEmail}` : ""}
        </div>
      ) : null}

      <form onSubmit={submit} className="mt-16">
        <label className="switch">
          <input type="checkbox" checked={assignToMe} onChange={(event) => setAssignToMe(event.target.checked)} />
          <span>Assign this incident to me</span>
        </label>
        <div className="field mt-16">
          <label htmlFor="incident-status">Review status</label>
          <select id="incident-status" className="select" value={status} onChange={(event) => setStatus(event.target.value)}>
            {INCIDENT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="incident-note">
            Administrator note{status === INCIDENT_STATUS.DISMISSED ? " (dismissal reason required)" : ""}
          </label>
          <textarea
            id="incident-note"
            className={`textarea${error ? " invalid" : ""}`}
            value={note}
            maxLength={1000}
            onChange={(event) => { setNote(event.target.value); setError(""); }}
            placeholder="What was checked, who was contacted, and the outcome."
          />
          {error ? <span className="field-error">{error}</span> : (
            <span className="field-hint">Stored with your admin account and timestamp in the audit log.</span>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Spinner sm light /> : "Save review"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
