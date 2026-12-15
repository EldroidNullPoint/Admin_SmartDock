import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAdminActions, useCameraEvents, useEquipment, useTransactions } from "../hooks/useData";
import { useEvidenceImage } from "../hooks/useEvidenceImage";
import { auditTransactionPhotoView, getTransactionPhoto } from "../services/transactionPhotoService";
import { formatDateTime } from "../utils/loan";
import { downloadText, toCsv } from "../utils/csv";
import { DetailRow, EmptyState, ErrorCard, Modal, PageLoading, Spinner, TypePill } from "../components/ui";
import { IconAlert, IconDownload, IconHistory, IconSearch } from "../components/ui/Icons";

const TYPES = [
  ["all", "All events"],
  ["borrow", "Borrowed"],
  ["return", "Returned"],
  ["overdue", "Overdue"],
  ["alert", "Security alerts"],
];

export default function HistoryPage() {
  const [limit, setLimit] = useState(500);
  const [auditLimit, setAuditLimit] = useState(200);
  const { docs: transactions, loading, error } = useTransactions(limit);
  const { docs: adminActions, error: adminActionsError } = useAdminActions(auditLimit);
  const { docs: equipment } = useEquipment();
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [box, setBox] = useState("all");
  const [borrower, setBorrower] = useState("all");
  const [search, setSearch] = useState("");
  const [photo, setPhoto] = useState(null);
  const [alertPhoto, setAlertPhoto] = useState(null);
  const { docs: cameraEvents } = useCameraEvents();
  const cameraByTxn = useMemo(() => {
    const map = new Map();
    cameraEvents.forEach((ev) => {
      if (ev.transactionEventId) map.set(ev.transactionEventId, ev);
    });
    return map;
  }, [cameraEvents]);

  const borrowers = useMemo(() => {
    const m = new Map();
    transactions.forEach((t) => t.uid && !m.has(t.uid) && m.set(t.uid, t.userName || t.uid));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [transactions]);

  const boxes = useMemo(() => {
    const m = new Map(equipment.map((e) => [e.id, `Box ${e.boxNumber} · ${e.name}`]));
    transactions.forEach((t) => t.equipmentId && !m.has(t.equipmentId) && m.set(t.equipmentId, `Box ${t.boxNumber} · ${t.equipmentName || t.equipmentId}`));
    return [...m.entries()];
  }, [equipment, transactions]);

  const statuses = useMemo(
    () => [...new Set(transactions.map((t) => t.status).filter(Boolean))].sort(),
    [transactions],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (type !== "all" && t.type !== type) return false;
      if (status !== "all" && t.status !== status) return false;
      if (box !== "all" && t.equipmentId !== box) return false;
      if (borrower !== "all" && t.uid !== borrower) return false;
      if (q && !`${t.userName} ${t.equipmentName} ${t.equipmentId} ${t.note}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [transactions, type, status, box, borrower, search]);

  const openPhoto = async (transaction) => {
    setPhoto({ transaction, loading: true, error: "", data: null, url: "" });
    try {
      const data = await getTransactionPhoto(transaction.id);
      let url = "";
      if (data?.jpeg) {
        const bytes = typeof data.jpeg.toUint8Array === "function"
          ? data.jpeg.toUint8Array()
          : data.jpeg;
        url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
      }
      setPhoto({ transaction, loading: false, error: "", data, url });
      auditTransactionPhotoView(transaction).catch((err) =>
        console.error("transaction photo audit failed", err)
      );
    } catch (err) {
      setPhoto({ transaction, loading: false, error: err?.message || "Could not load the photo.", data: null, url: "" });
    }
  };

  const closePhoto = () => {
    if (photo?.url) URL.revokeObjectURL(photo.url);
    setPhoto(null);
  };

  const exportCsv = () => {    const csv = toCsv(rows, [
      { key: "timestamp", label: "Timestamp (ISO)", format: (v) => (v ? new Date(v).toISOString() : "") },
      { key: "timestamp", label: "Local time", format: (v) => formatDateTime(v) },
      { key: "type", label: "Type" },
      { key: "status", label: "Status" },
      { key: "source", label: "Source" },
      { key: "userName", label: "Borrower" },
      { key: "uid", label: "Borrower UID" },
      { key: "equipmentName", label: "Equipment" },
      { key: "equipmentId", label: "Equipment ID" },
      { key: "boxNumber", label: "Box" },
      { key: "note", label: "Note" },
    ]);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    downloadText(`smartdock-history-${stamp}.csv`, csv);
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Borrowing history</h1>
          <p className="sub">Every borrow, return, overdue and alert event · newest first · {rows.length} of {transactions.length} shown</p>
        </div>
        <div className="actions">
          <Link className="btn btn-outline" to="/overdue">
            <IconAlert size={18} />
            Overdue loans
          </Link>
          <button className="btn btn-primary" onClick={exportCsv} disabled={rows.length === 0}>
            <IconDownload size={18} />
            Export CSV
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="input-wrap search">
          <input className="input" placeholder="Search borrower, item or note…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <span className="eye" style={{ pointerEvents: "none" }}>
            <IconSearch />
          </span>
        </div>
        <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {statuses.map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
        <select className="select" value={borrower} onChange={(e) => setBorrower(e.target.value)}>
          <option value="all">All borrowers</option>
          {borrowers.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select className="select" value={box} onChange={(e) => setBox(e.target.value)}>
          <option value="all">All boxes</option>
          {boxes.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        {(type !== "all" || status !== "all" || box !== "all" || borrower !== "all" || search) && (
          <button
            className="link-btn"
            onClick={() => {
              setType("all");
              setStatus("all");
              setBox("all");
              setBorrower("all");
              setSearch("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<IconHistory size={24} />} title={transactions.length === 0 ? "No events logged yet" : "No events match these filters"} hint={transactions.length === 0 ? "Borrow and return events from the app and the tower will appear here in real time." : "Try clearing or changing the filters."} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Event</th>
                <th>Status</th>
                <th>Source</th>
                <th>Borrower</th>
                <th>Equipment</th>
                <th>Box</th>
                <th>Note</th>
                <th style={{ textAlign: "right" }}>Photo</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(t.timestamp)}</td>
                  <td>
                    <TypePill type={t.type} />
                  </td>
                  <td className="muted">{t.status || "—"}</td>
                  <td className="muted">{t.source || "—"}</td>
                  <td>
                    {t.uid ? (
                      <Link to={`/borrowers/${t.uid}`} style={{ color: "var(--text-primary)" }}>
                        {t.userName || t.uid}
                      </Link>
                    ) : (
                      <span className="muted">{t.type === "alert" ? "No active session" : "—"}</span>
                    )}
                  </td>
                  <td className="bold">{t.equipmentName || t.equipmentId}</td>
                  <td>{t.boxNumber || "—"}</td>
                  <td className="muted">{t.note || "—"}</td>
                  <td style={{ textAlign: "right" }}>
                    {t.type === "borrow" || t.type === "return" ? (
                      <button className="btn btn-outline btn-sm" onClick={() => openPhoto(t)}>
                        View photo
                      </button>
                    ) : t.type === "alert" ? (
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() =>
                          setAlertPhoto({
                            txn: t,
                            cameraEvent: cameraByTxn.get(t.eventId || t.id) || null,
                          })
                        }
                      >
                        View photo
                      </button>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {transactions.length >= limit && (
        <div className="mt-16" style={{ textAlign: "center" }}>
          <button className="btn btn-outline" onClick={() => setLimit((value) => value + 500)}>
            Load 500 more
          </button>
        </div>
      )}

      <section className="mt-24">
        <div className="card-header">
          <div>
            <div className="section-title">Administrator action audit</div>
            <div className="section-sub">Immutable records of sensitive corrections and overrides</div>
          </div>
        </div>
        {adminActionsError ? (
          <div className="card-error">Could not load admin audit records. Check the published Firestore adminActions rules.</div>
        ) : adminActions.length === 0 ? (
          <div className="card-muted">No administrator overrides have been recorded.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Action</th>
                  <th>Administrator</th>
                  <th>Target</th>
                  <th>Reason</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {adminActions.map((action) => (
                  <tr key={action.id}>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(action.timestamp)}</td>
                    <td className="bold">{action.action.replaceAll("_", " ")}</td>
                    <td>{action.actorEmail || action.actorUid}</td>
                    <td>{action.targetType} · {action.targetId}</td>
                    <td>{action.reason}</td>
                    <td className="muted">
                      {auditState(action.previousState)} → {auditState(action.resultingState)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {adminActions.length >= auditLimit && (
          <div className="mt-16" style={{ textAlign: "center" }}>
            <button className="btn btn-outline" onClick={() => setAuditLimit((value) => value + 200)}>
              Load 200 more audit records
            </button>
          </div>
        )}
      </section>

      {photo && (
        <Modal
          title="Transaction photo"
          subtitle={`${photo.transaction.type || "event"} · ${formatDateTime(photo.transaction.timestamp)}`}
          width={760}
          onClose={closePhoto}
        >
          {photo.loading ? (
            <Spinner />
          ) : photo.error ? (
            <div className="card-error">{photo.error}</div>
          ) : (
            <>
              {photo.url ? (
                <img
                  src={photo.url}
                  alt=""
                  style={{ width: "100%", borderRadius: 8, background: "#000" }}
                />
              ) : (
                <div className="card-muted">
                  No transaction photo is available.
                  {photo.data?.captureReason ? ` ${photo.data.captureReason}` : ""}
                </div>
              )}
              <div className="grid-2" style={{ gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                <DetailRow label="Borrower" value={photo.transaction.userName || photo.transaction.uid || "—"} />
                <DetailRow label="Box" value={photo.transaction.boxNumber || "—"} />
                <DetailRow label="Transaction" value={<span className="mono">{photo.transaction.id}</span>} />
                <DetailRow label="Capture status" value={photo.data?.captureStatus || "NOT CAPTURED"} />
                <DetailRow label="Captured" value={photo.data?.capturedAt ? formatDateTime(photo.data.capturedAt) : "—"} />
                <DetailRow label="Retention" value="30 days" />
              </div>
              {!photo.data ? (
                <div className="meta mt-8">
                  The camera service has not uploaded a photo for this transaction yet.
                </div>
              ) : null}
            </>
          )}
        </Modal>
      )}

      {alertPhoto && <AlertPhotoModal info={alertPhoto} onClose={() => setAlertPhoto(null)} />}
    </>
  );
}

function AlertPhotoModal({ info, onClose }) {
  const { txn, cameraEvent } = info;
  const evidence = useEvidenceImage(
    cameraEvent?.photoAvailable ? cameraEvent.id : "",
  );
  const unavailableReason =
    cameraEvent?.captureReason ||
    (cameraEvent && !cameraEvent.photoAvailable
      ? "The camera snapshot could not be uploaded."
      : "No camera snapshot is attached to this alert (camera service offline or the event was not captured).");
  return (
    <Modal
      title="Alert photo"
      subtitle={`${txn.incidentCode || txn.note || "Security alert"} - ${formatDateTime(txn.timestamp)}`}
      width={760}
      onClose={onClose}
    >
      {cameraEvent?.photoAvailable ? (
        evidence.error ? (
          <div className="card-error">
            <strong>Photo unavailable.</strong> {unavailableReason}
          </div>
        ) : evidence.loading || !evidence.src ? (
          <div className="card-muted inline"><Spinner sm /> Loading camera evidence...</div>
        ) : (
          <img
            className="violation-photo"
            src={evidence.src}
            alt={`Alert evidence${txn.boxNumber ? ` for Box ${txn.boxNumber}` : ""}`}
          />
        )
      ) : (
        <div className="card-muted">
          <strong>Photo unavailable.</strong> {unavailableReason}
        </div>
      )}
      {txn.note ? <div className="card-muted mt-12">{txn.note}</div> : null}
    </Modal>
  );
}

function auditState(state = {}) {
  const fields = ["accountStatus", "rfidStatus", "rfidCardUid", "status", "flagged", "borrowingEnabled"];
  const entries = fields.filter((field) => state[field] !== undefined).map((field) => `${field}: ${state[field] || "none"}`);
  return entries.join(" · ") || "Recorded";
}
