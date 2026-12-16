import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCameraHealth, useDevices, useEquipment, useUsers } from "../hooks/useData";
import { DEVICE_OFFLINE_AFTER_MINUTES, EQUIPMENT_STATUS, MAX_BOXES } from "../config/operations";
import { isUiPreview } from "../preview/mockData";
import { formatDateTime } from "../utils/loan";
import BoxCard from "../components/equipment/BoxCard";
import { AnimatedNumber, EmptyState, ErrorCard, PageLoading } from "../components/ui";
import { IconBox } from "../components/ui/Icons";

export default function DashboardPage() {
  const navigate = useNavigate();
  const { docs: equipment, stats, now, loading, error, fromCache, lastSyncedAt } = useEquipment();
  const { docs: users } = useUsers();
  const { docs: devices } = useDevices();
  const { health: cameraHealth } = useCameraHealth();
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const updateOnline = () => setBrowserOnline(navigator.onLine);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  const deviceWindow = DEVICE_OFFLINE_AFTER_MINUTES * 60 * 1000;
  const deviceById = new Map(devices.map((d) => [d.id, d]));
  const onlineDevices = devices.filter((device) => device.lastSeenAt && now - device.lastSeenAt <= deviceWindow);
  const visibleBoxes = equipment.filter((e) => e.boxNumber >= 1 && e.boxNumber <= MAX_BOXES).slice(0, MAX_BOXES);
  const workingBoxes = visibleBoxes.filter((box) => {
    const dev = box.deviceId ? deviceById.get(box.deviceId) : devices.length === 1 ? devices[0] : null;
    const devOnline = Boolean(dev && dev.lastSeenAt && now - dev.lastSeenAt <= deviceWindow && dev.rfidReaderOk !== false);
    const boxOk = box.status !== EQUIPMENT_STATUS.MISSING && box.status !== EQUIPMENT_STATUS.INACTIVE;
    return devOnline && boxOk;
  }).length;
  const firebaseStatus = isUiPreview
    ? { label: "Preview", tone: " tone-amber", hint: "Mock data · Firebase not plugged in" }
    : !browserOnline
      ? { label: "Offline", tone: " tone-red", hint: "Browser offline" }
      : error
        ? { label: "Error", tone: " tone-red", hint: "Firestore unreachable" }
        : fromCache
          ? { label: "Syncing", tone: " tone-amber", hint: "Showing cached data" }
          : {
              label: "Live",
              tone: " tone-green",
              hint: lastSyncedAt ? `Synced ${formatDateTime(lastSyncedAt)}` : "Firestore connected",
            };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="stat-grid stat-grid--3x2">
        <div className="stat-tile tone-green">
          <span className="label">Available</span>
          <span className="value">
            <AnimatedNumber value={stats.available} />/<AnimatedNumber value={stats.total || MAX_BOXES} />
          </span>
          <span className="hint">{stats.borrowed} borrowed · {stats.dueSoon} due soon</span>
        </div>
        <div className={`stat-tile${stats.overdue ? " tone-red" : ""}`}>
          <span className="label">Overdue</span>
          <span className="value"><AnimatedNumber value={stats.overdue} /></span>
          <span className="hint">{stats.escalated} past the grace period</span>
        </div>
        <div className="stat-tile">
          <span className="label">Borrowers</span>
          <span className="value"><AnimatedNumber value={users.length} /></span>
          <span className="hint">
            {users.filter((u) => u.rfidCardUid).length} with an RFID card
            {users.filter((u) => u.accountStatus === "REGISTERED_PENDING_VERIFICATION").length > 0
              ? ` · ${users.filter((u) => u.accountStatus === "REGISTERED_PENDING_VERIFICATION").length} pending`
              : ""}
          </span>
        </div>
        <div className={`stat-tile${firebaseStatus.tone}`}>
          <span className="label">Firebase</span>
          <span className="value" style={{ fontSize: 28 }}>{firebaseStatus.label}</span>
          <span className="hint">{firebaseStatus.hint}</span>
        </div>
        <div className={`stat-tile${devices.length && workingBoxes === 0 ? " tone-red" : workingBoxes < MAX_BOXES ? " tone-amber" : ""}`}>
          <span className="label">Devices online</span>
          <span className="value">
            {devices.length ? (
              <>
                <AnimatedNumber value={workingBoxes} />/<AnimatedNumber value={MAX_BOXES} />
              </>
            ) : (
              "—"
            )}
          </span>
          <span className="hint">
            {!devices.length
              ? "no heartbeat received"
              : `${onlineDevices.length}/${devices.length} tower online · ${workingBoxes} of ${MAX_BOXES} boxes OK`}
          </span>
        </div>
        <div className={`stat-tile${!cameraHealth ? "" : cameraHealth.cameraConnected ? " tone-green" : " tone-red"}`}>
          <span className="label">Camera</span>
          <span className="value" style={{ fontSize: 28 }}>
            {!cameraHealth ? "—" : cameraHealth.cameraConnected ? "Online" : "Offline"}
          </span>
          <span className="hint">
            {!cameraHealth
              ? "no camera heartbeat"
              : cameraHealth.recording
                ? `Recording ${cameraHealth.currentSegment || ""}`.trim()
                : cameraHealth.cameraConnected
                  ? "Connected · Idle"
                  : "Camera disconnected"}
          </span>
        </div>
      </div>

      <section className="mt-24">
        <div className="card-header">
          <div>
            <div className="section-title">Box status</div>
          </div>
          <Link className="link-btn" to="/equipment">
            See all
          </Link>
        </div>
        {visibleBoxes.length === 0 ? (
          <EmptyState
            icon={<IconBox size={24} />}
            title="No equipment has been registered"
            hint="Add boxes from the Equipment page; they will appear here as soon as they exist in Firestore."
            action={
              <Link className="btn btn-primary" to="/equipment">
                Go to Equipment
              </Link>
            }
          />
        ) : (
          <div className="box-grid box-grid--2x2">
            {visibleBoxes.map((e) => (
              <BoxCard key={e.id} equipment={e} now={now} onClick={() => navigate("/equipment")} />
            ))}
          </div>
        )}
      </section>

    </>
  );
}
