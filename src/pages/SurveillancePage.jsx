import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSurveillanceSegments } from "../hooks/useSurveillance";
import { useCameraHealth } from "../hooks/useData";
import { auditSurveillanceView } from "../services/surveillanceService";
import { formatDateTime } from "../utils/loan";
import { ErrorCard, Modal, PageLoading } from "../components/ui";
import { IconClock } from "../components/ui/Icons";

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
  const [date, setDate] = useState(() => params.get("date") || localDate());
  const [playing, setPlaying] = useState(null);
  const [startAt, setStartAt] = useState(0);
  const videoRef = useRef(null);
  const { docs: segments, loading, error } = useSurveillanceSegments(date);
  const { health } = useCameraHealth();

  const byHour = useMemo(() => {
    const map = new Map();
    segments.forEach((segment) => map.set(hourOf(segment.hourStart), segment));
    return map;
  }, [segments]);

  const summary = useMemo(() => ({
    complete: segments.filter((segment) => segment.status === "COMPLETE").length,
    recording: segments.filter((segment) => segment.status === "RECORDING").length,
    failed: segments.filter((segment) => segment.status === "FAILED").length,
    incidents: segments.reduce((total, segment) => total + segment.incidentCount, 0),
    bytes: segments.reduce((total, segment) => total + segment.fileSizeBytes, 0),
  }), [segments]);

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

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>24-hour surveillance</h1>
          <p className="sub">
            {summary.complete} complete · {summary.recording} recording · {summary.failed} failed · {summary.incidents} linked incident{summary.incidents === 1 ? "" : "s"} · {sizeLabel(summary.bytes)} on disk
          </p>
        </div>
        <div className="actions">
          <input className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Surveillance date" />
        </div>
      </div>

      <div className="card-muted mb-16">
        <div className="inline">
          <span className={health?.cameraConnected ? "pill pill-available" : "pill pill-overdue"}>
            Camera {health?.cameraConnected ? "online" : "offline"}
          </span>
          <span className={health?.serialConnected ? "pill pill-available" : "pill pill-overdue"}>
            ESP32 {health?.serialConnected ? "connected" : "disconnected"}
          </span>
          <span className={`pill ${health?.recording ? "pill-due-soon" : "pill-outline"}`}>
            {health?.recording ? `Recording ${health.currentSegment || ""}` : "Not recording"}
          </span>
          <span className="pill pill-outline">Firebase: {health?.firebaseStatus || "unknown"}</span>
          <span className="pill pill-outline">Retention: {health?.retentionDays || 0} days</span>
        </div>
        <div className="meta mt-8">
          Segments are recorded hourly by <span className="mono">SmartDock_Snek</span>. Remote playback needs a Storage bucket
          and signed URL; local playback URLs only work on the monitoring laptop. Missing/failed hours are shown honestly.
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
              <th>Incidents</th>
              <th>Invalid / unauthorized</th>
              <th>System</th>
              <th style={{ textAlign: "right" }}>Evidence</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 24 }, (_, hour) => {
              const segment = byHour.get(hour);
              const status = segment?.status || "MISSING";
              const playable = Boolean(segment?.playbackUrl || segment?.localUrl) && ["COMPLETE", "UPLOADING"].includes(status);
              return (
                <tr key={hour}>
                  <td className="bold"><IconClock size={14} /> {pad(hour)}:00–{pad(hour)}:59</td>
                  <td>
                    <span className={`pill ${STATUS_CLASS[status] || "pill-outline"}`}>{status}</span>
                  </td>
                  <td>{segment ? durationLabel(segment.durationSeconds) : "—"}</td>
                  <td>{segment ? sizeLabel(segment.fileSizeBytes) : "—"}</td>
                  <td>
                    {segment ? segment.incidentCount : 0}
                    {segment && segment.incidentCount > 0 ? (
                      <div className="meta">
                        {segment.physicalMovementCount} movement{segment.physicalMovementCount === 1 ? "" : "s"}
                      </div>
                    ) : null}
                  </td>
                  <td>{segment ? `${segment.invalidAttemptCount} / ${segment.unauthorizedAttemptCount}` : "—"}</td>
                  <td>{segment ? segment.systemAlertCount : "—"}</td>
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
      </div>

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
