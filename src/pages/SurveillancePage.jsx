import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSurveillanceSegments } from "../hooks/useSurveillance";
import { useCameraHealth, useTransactions } from "../hooks/useData";
import { usePagination } from "../hooks/usePagination";
import { useEvidenceImage } from "../hooks/useEvidenceImage";
import { auditSurveillanceView } from "../services/surveillanceService";
import { MAX_BOXES } from "../config/operations";
import { formatDateTime } from "../utils/loan";
import { EmptyState, ErrorCard, Modal, PageLoading, Pagination, Spinner, TypePill } from "../components/ui";
import { IconCamera, IconClock, IconDownload, IconSearch } from "../components/ui/Icons";

const localDate = (date = new Date()) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

const pad = (value) => String(value).padStart(2, "0");
const hourOf = (ms) => new Date(ms).getHours();
const sizeLabel = (bytes) => {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
const durationLabel = (seconds) => {
  if (!seconds) return "—";
  const minutes = Math.round(seconds / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
};

const STATUS_CLASS = {
  COMPLETE: "pill-available",
  RECORDING: "pill-due-soon",
  UPLOADING: "pill-borrowed",
  FAILED: "pill-overdue",
  MISSING: "pill-outline",
};

export default function SurveillancePage() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState("captures"); // "captures" | "timeline"
  const [date, setDate] = useState(() => params.get("date") || localDate());
  const [viewFilter, setViewFilter] = useState("all"); // "all" | "active" | "incidents"
  const [selectedHour, setSelectedHour] = useState(null);
  const [captureSearch, setCaptureSearch] = useState("");
  const [captureBox, setCaptureBox] = useState("all");
  const [captureType, setCaptureType] = useState("all");
  const [photoTxn, setPhotoTxn] = useState(null);
  const [playing, setPlaying] = useState(null);
  const [startAt, setStartAt] = useState(0);
  const videoRef = useRef(null);
  const { docs: segments, loading, error } = useSurveillanceSegments(date);
  const { docs: transactions } = useTransactions(200);
  const { health } = useCameraHealth();

  const byHour = useMemo(() => {
    const map = new Map();
    segments.forEach((segment) => map.set(hourOf(segment.hourStart), segment));
    return map;
  }, [segments]);

  const openSegment = async (segment, offset = 0) => {
    setStartAt(Math.max(0, Number(offset) || 0));
    setPlaying(segment);
    try {
      await auditSurveillanceView(segment);
    } catch (err) {
      console.error("surveillance audit failed", err);
    }
  };

  useEffect(() => {
    const queryDate = params.get("date");
    if (queryDate && queryDate !== date) setDate(queryDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    if (loading || playing) return;
    const hour = Number(params.get("hour"));
    if (Number.isNaN(hour) || !byHour.has(hour)) return;
    const segment = byHour.get(hour);
    if (segment?.playbackUrl || segment?.localUrl) {
      openSegment(segment, Number(params.get("t")) || 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, byHour, params]);

  const visibleHours = useMemo(() => {
    return Array.from({ length: 24 }, (_, hour) => hour).filter((hour) => {
      if (selectedHour !== null) return hour === selectedHour;
      const segment = byHour.get(hour);
      if (viewFilter === "active") return Boolean(segment && segment.status !== "MISSING");
      if (viewFilter === "incidents") return Boolean(segment && segment.incidentCount > 0);
      return true;
    });
  }, [byHour, selectedHour, viewFilter]);

  const captureRows = useMemo(() => {
    const q = captureSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (captureBox !== "all" && String(t.boxNumber) !== captureBox) return false;
      if (captureType !== "all" && (t.type || "").toUpperCase() !== captureType) return false;
      if (q && !`${t.userName} ${t.equipmentName} ${t.note} box ${t.boxNumber}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [transactions, captureBox, captureType, captureSearch]);
  const { page, setPage, pageSize, setPageSize, totalItems, pageItems } = usePagination(captureRows, 10);

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="eq-console">
        <div className="eq-console-bar" style={{ justifyContent: "space-between" }}>
          <div className="br-tabs" style={{ borderBottom: "none", paddingBottom: 0 }}>
            <button type="button" className={`br-tab${tab === "captures" ? " active" : ""}`} onClick={() => setTab("captures")}>
              Transaction Captures ({transactions.length})
            </button>
            <button type="button" className={`br-tab${tab === "timeline" ? " active" : ""}`} onClick={() => setTab("timeline")}>
              24h Timeline
            </button>
          </div>
          {tab === "timeline" && (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginLeft: "auto" }}>
              <input
                className="input"
                style={{ borderRadius: 8, height: 34, width: "auto" }}
                type="date"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                  setSelectedHour(null);
                }}
                aria-label="Surveillance date"
              />
              <select
                className="select"
                style={{ height: 34, borderRadius: 8, minWidth: 140 }}
                aria-label="Filter hours"
                value={selectedHour !== null ? "hour" : viewFilter}
                onChange={(e) => {
                  setSelectedHour(null);
                  setViewFilter(e.target.value);
                }}
              >
                <option value="all">All 24 hours</option>
                <option value="active">Recorded &amp; active</option>
                <option value="incidents">With incidents</option>
                {selectedHour !== null && <option value="hour">Hour {pad(selectedHour)}:00</option>}
              </select>
            </div>
          )}
        </div>

        <div className="eq-console-bar" style={{ background: "#fafcfb", padding: "10px 18px" }}>
          <div className="surv-health-row" style={{ justifyContent: "flex-start" }}>
            <span className={health?.cameraConnected ? "pill pill-available" : "pill pill-overdue"}>
              Camera {health?.cameraConnected ? "online" : "offline"}
            </span>
            <span className={`pill ${health?.recording ? "pill-due-soon" : "pill-outline"}`}>
              {health?.recording ? `Recording ${health.currentSegment || ""}` : "Idle"}
            </span>
            <span className="pill pill-outline mono">Retention: {health?.retentionDays || 0}d</span>
          </div>
        </div>

        {tab === "captures" ? (
          <>
            <div className="eq-console-bar" style={{ background: "#fafcfb" }}>
              <div className="input-wrap search">
                <input
                  className="input"
                  placeholder="Search borrower, item or note…"
                  value={captureSearch}
                  onChange={(e) => setCaptureSearch(e.target.value)}
                />
                <span className="eye" style={{ pointerEvents: "none" }}>
                  <IconSearch />
                </span>
              </div>
              <select className="select" style={{ minWidth: 130 }} aria-label="Filter by box" value={captureBox} onChange={(e) => setCaptureBox(e.target.value)}>
                <option value="all">All boxes</option>
                {Array.from({ length: MAX_BOXES }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={String(n)}>
                    Box {n}
                  </option>
                ))}
              </select>
              <select className="select" style={{ minWidth: 140 }} aria-label="Filter by event type" value={captureType} onChange={(e) => setCaptureType(e.target.value)}>
                <option value="all">All events</option>
                <option value="BORROW">Borrow</option>
                <option value="RETURN">Return</option>
                <option value="OVERDUE">Overdue</option>
                <option value="ALERT">Alert</option>
              </select>
            </div>

            {captureRows.length === 0 ? (
              <div style={{ padding: 24 }}>
                <EmptyState
                  icon={<IconCamera size={24} />}
                  title="No transaction captures match"
                  hint="Transaction snapshots appear here as borrows, returns, and alerts occur."
                />
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Box</th>
                      <th>Event</th>
                      <th>Borrower</th>
                      <th>Equipment</th>
                      <th>Capture</th>
                      <th style={{ textAlign: "right" }}>Photo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((t) => {
                      const canView = Boolean(t.imageUrl || t.imageData || t.eventId || t.imageStatus === "UPLOADED");
                      const isAlert = (t.type || "").toUpperCase() === "ALERT" || t.imageStatus === "FAILED";
                      return (
                        <tr key={t.id} className={isAlert ? "eq-row-overdue" : undefined}>
                          <td className="muted mono" style={{ whiteSpace: "nowrap" }}>{formatDateTime(t.timestamp)}</td>
                          <td>
                            {t.boxNumber ? (
                              <span className="box-bay-code mono">BOX {String(t.boxNumber).padStart(2, "0")}</span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td><TypePill type={t.type} /></td>
                          <td className="bold">{t.userName || <span className="muted">—</span>}</td>
                          <td>{t.equipmentName || t.equipmentId || "—"}</td>
                          <td>
                            <span className={`box-telemetry-tag mono${t.imageStatus === "UPLOADED" ? " is-fresh" : t.imageStatus === "FAILED" ? " is-stale" : ""}`}>
                              {t.imageStatus || "NOT_REQUIRED"}
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            {canView ? (
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => setPhotoTxn(t)}>
                                <IconCamera size={15} />
                                View
                              </button>
                            ) : (
                              <span className="muted small">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <Pagination page={page} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
              </div>
            )}
          </>
        ) : (
          <>
            <div className="surv-timeline-wrap">
          <div className="surv-timeline-head">
            <span className="box-bay-code mono">24H TIMELINE · {date}</span>
            {selectedHour !== null ? (
              <button type="button" className="link-btn" onClick={() => setSelectedHour(null)}>
                Clear hour ({pad(selectedHour)}:00)
              </button>
            ) : (
              <span className="box-micro mono">Click an hour block to inspect</span>
            )}
          </div>
          <div className="surv-timeline">
            {Array.from({ length: 24 }, (_, hour) => {
              const segment = byHour.get(hour);
              const status = segment?.status || "MISSING";
              const hasIncident = Boolean(segment && segment.incidentCount > 0);
              const cls =
                status === "FAILED" || hasIncident
                  ? "is-alert"
                  : status === "COMPLETE"
                    ? "is-complete"
                    : status === "RECORDING" || status === "UPLOADING"
                      ? "is-recording"
                      : "is-missing";
              return (
                <button
                  key={hour}
                  type="button"
                  className={`surv-block ${cls}${selectedHour === hour ? " is-selected" : ""}`}
                  onClick={() => setSelectedHour((prev) => (prev === hour ? null : hour))}
                  title={`${pad(hour)}:00–${pad(hour)}:59 · ${status}${segment ? ` · ${sizeLabel(segment.fileSizeBytes)}` : ""}`}
                >
                  <span className="surv-block-bar" />
                  <span className="surv-block-hr mono">{pad(hour)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Hour</th>
                <th>Status</th>
                <th>Duration</th>
                <th>Size</th>
                <th style={{ textAlign: "right" }}>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {visibleHours.map((hour) => {
                const segment = byHour.get(hour);
                const status = segment?.status || "MISSING";
                const isAlert = status === "FAILED" || Boolean(segment && segment.incidentCount > 0);
                const playable = Boolean(segment?.playbackUrl || segment?.localUrl) && ["COMPLETE", "UPLOADING"].includes(status);
                return (
                  <tr key={hour} className={`${isAlert ? "eq-row-overdue " : ""}${status === "MISSING" ? "surv-row-missing" : ""}`}>
                    <td className="bold mono">
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <IconClock size={14} /> {pad(hour)}:00–{pad(hour)}:59
                      </span>
                    </td>
                    <td>
                      <span className={`pill ${STATUS_CLASS[status] || "pill-outline"}`}>{status}</span>
                    </td>
                    <td className="mono">{segment ? durationLabel(segment.durationSeconds) : "—"}</td>
                    <td className="mono">{segment ? sizeLabel(segment.fileSizeBytes) : "—"}</td>
                    <td>
                    <div className="actions">
                      {playable ? (
                        <button className="btn btn-outline btn-sm" onClick={() => openSegment(segment)}>
                          Play video
                        </button>
                      ) : (
                        <span className="muted">{status === "RECORDING" ? "In progress" : "Not available"}</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            </tbody>
          </table>
          {visibleHours.length === 0 && (
            <div style={{ padding: 24, textAlign: "center" }} className="muted">
              No hours match the selected filter.
            </div>
          )}
        </div>
          </>
        )}
      </div>

      {photoTxn && <TransactionPhotoModal txn={photoTxn} onClose={() => setPhotoTxn(null)} />}

      {playing && (
        <Modal
          title={`Surveillance ${playing.date} ${pad(hourOf(playing.hourStart))}:00`}
          subtitle={`${formatDateTime(playing.hourStart)} · ${durationLabel(playing.durationSeconds)}`}
          width={860}
          onClose={() => setPlaying(null)}
        >
          <video
            ref={videoRef}
            controls
            autoPlay
            style={{ width: "100%", borderRadius: 8, background: "#000" }}
            src={playing.playbackUrl || playing.localUrl}
            onLoadedMetadata={() => {
              if (videoRef.current && startAt > 0) {
                videoRef.current.currentTime = startAt;
              }
            }}
          />
          {playing.localUrl && !playing.playbackUrl ? (
            <div className="meta mt-8">
              Local-only URL. Open this page on the monitoring laptop, or configure Storage to generate signed playback links.
            </div>
          ) : null}
        </Modal>
      )}
    </>
  );
}

function TransactionPhotoModal({ txn, onClose }) {
  const directSrc = txn.imageData || txn.imageUrl || null;
  const { src: fetchedSrc, loading, error } = useEvidenceImage(directSrc ? null : txn.eventId || null);
  const src = directSrc || fetchedSrc;
  const bayCode = txn.boxNumber ? `BOX ${String(txn.boxNumber).padStart(2, "0")}` : "TOWER";

  return (
    <Modal
      width={680}
      title={txn.equipmentName || txn.equipmentId || "Transaction capture"}
      subtitle={`${bayCode} · ${(txn.type || "EVENT").toUpperCase()} · ${formatDateTime(txn.timestamp)}`}
      onClose={onClose}
    >
      <div className="mr-form">
        <div className="mr-summary">
          <span className="box-bay-code mono">{bayCode}</span>
          <TypePill type={txn.type} />
          <span className="mr-borrower">
            {txn.userName ? (
              <>
                By <strong>{txn.userName}</strong>
              </>
            ) : (
              "No active session"
            )}
          </span>
          {txn.source && <span className="box-micro mono" style={{ marginLeft: "auto" }}>{txn.source}</span>}
        </div>

        <div className="surv-photo-frame">
          {loading ? (
            <Spinner />
          ) : src ? (
            <img src={src} alt={`${txn.equipmentName || "Transaction"} capture`} />
          ) : (
            <div className="surv-photo-empty">
              <IconCamera size={24} />
              <span>{error?.message || "No snapshot stored for this transaction yet."}</span>
            </div>
          )}
        </div>

        {txn.note && <div className="box-micro mono">{txn.note}</div>}

        <div className="modal-actions eq-modal-footer">
          {src && (
            <a className="btn btn-outline" href={src} download={`${txn.id || "capture"}.jpg`}>
              <IconDownload size={16} />
              Download
            </a>
          )}
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
