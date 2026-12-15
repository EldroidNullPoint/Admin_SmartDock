import { useMemo } from "react";
import { useDevices, useEquipment, useTransactions } from "../hooks/useData";
import { DEVICE_OFFLINE_AFTER_MINUTES, EQUIPMENT_STATUS, MAX_BOXES } from "../config/operations";
import { useLoanHelpers } from "../hooks/policyContext";
import { formatDateTime } from "../utils/loan";
import { EmptyState, EquipmentThumb, ErrorCard, PageLoading, StatusPill } from "../components/ui";
import { IconBox } from "../components/ui/Icons";

const MINUTE = 60 * 1000;

function relativeAge(ts, now) {
  if (!ts) return "—";
  const sec = Math.max(0, Math.floor((now - ts) / 1000));
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function wifiLabel(rssi) {
  if (!rssi) return "—";
  if (rssi >= -60) return `${rssi} dBm · Strong`;
  if (rssi >= -75) return `${rssi} dBm · Fair`;
  return `${rssi} dBm · Weak`;
}

function deviceState(device, now) {
  if (!device || !device.lastSeenAt) return { key: "unknown", label: "No heartbeat" };
  if (now - device.lastSeenAt <= DEVICE_OFFLINE_AFTER_MINUTES * MINUTE) {
    return { key: "online", label: "Online" };
  }
  return { key: "offline", label: "Offline" };
}

function sensorState(equipment) {
  const updatedAt = equipment.lastUpdatedAt;
  let occupied = "unknown";
  if (typeof equipment.occupied === "boolean") {
    occupied = equipment.occupied ? "present" : "empty";
  } else if (equipment.status === EQUIPMENT_STATUS.BORROWED) occupied = "empty";
  else if ([EQUIPMENT_STATUS.AVAILABLE, EQUIPMENT_STATUS.MAINTENANCE].includes(equipment.status)) occupied = "present";
  else if (equipment.status === EQUIPMENT_STATUS.MISSING) occupied = "missing";
  return { occupied, updatedAt };
}

export default function BoxesPage() {
  const { docs: equipment, now, loading, error } = useEquipment();
  const { docs: devices, error: devicesError } = useDevices();
  const { docs: transactions } = useTransactions(500);
  const { isOverdue } = useLoanHelpers();

  const visibleBoxes = useMemo(
    () => equipment.filter((e) => e.boxNumber >= 1 && e.boxNumber <= MAX_BOXES).slice(0, MAX_BOXES),
    [equipment],
  );

  const lastEventByBox = useMemo(() => {
    const map = new Map();
    transactions.forEach((txn) => {
      if (!txn.equipmentId || map.has(txn.equipmentId)) return;
      map.set(txn.equipmentId, txn);
    });
    return map;
  }, [transactions]);

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      {devicesError ? (
        <ErrorCard error={devicesError}>
          Device heartbeat data could not be read. Publish the updated Firestore rules.
        </ErrorCard>
      ) : devices.length === 0 ? (
        <div className="card-error mb-16">
          <strong>No device heartbeat received.</strong>{" "}
          The ESP32 does not publish a <span className="mono">devices</span> document yet, so online/offline status and
          sensor freshness cannot be trusted. Boxes are shown with an unknown device state.
        </div>
      ) : (
        <div className="stack mb-16" style={{ gap: 12 }}>
          {devices.map((device) => {
            const state = deviceState(device, now);
            const ledTone = state.key === "online" ? "green" : state.key === "offline" ? "red" : "neutral";
            const hasFault = state.key === "offline" || !device.timeValid || !device.rfidReaderOk || device.alarmActive;
            return (
              <div key={device.id} className={`eq-console${hasFault ? " eq-row-overdue" : ""}`}>
                <div className="eq-console-bar">
                  <div className="surv-health-row">
                    <span className={`box-led box-led--${ledTone}`} aria-hidden="true" />
                    <span className="box-bay-code mono">ESP32 CENTRAL BRAIN</span>
                    <span className="bold">{device.name}</span>
                    <span className={`pill ${state.key === "online" ? "pill-available" : state.key === "offline" ? "pill-overdue" : "pill-outline"}`}>
                      {state.label}
                    </span>
                    <span className="box-micro mono" title={device.lastSeenAt ? formatDateTime(device.lastSeenAt) : undefined}>
                      Heartbeat: {relativeAge(device.lastSeenAt, now)}
                    </span>
                  </div>
                  <div className="box-meta-top">
                    {device.alarmActive && <span className="pill pill-overdue">Alarm active</span>}
                    {device.authorizationActive && <span className="pill pill-borrowed">Auth active</span>}
                    {device.maintenanceMode && <span className="pill pill-due-soon">Maintenance</span>}
                    <span className="box-bay-tag mono">{device.boxCount || equipment.length} / {MAX_BOXES} BAYS</span>
                  </div>
                </div>

                <div className="tower-telemetry-grid">
                  <div className="tower-cell">
                    <span className="label">Firmware</span>
                    <span className="val mono">{device.firmwareVersion || "—"}</span>
                    <span className="sub mono">{device.id}</span>
                  </div>
                  <div className="tower-cell">
                    <span className="label">Network</span>
                    <span className="val mono">{device.ipAddress || "—"}</span>
                    <span className="sub mono">{wifiLabel(device.wifiRssi)}</span>
                  </div>
                  <div className="tower-cell">
                    <span className="label">Free heap</span>
                    <span className="val mono">{device.freeHeap ? `${Math.round(device.freeHeap / 1024)} KB` : "—"}</span>
                    <span className="sub mono">ESP32 memory</span>
                  </div>
                  <div className="tower-cell">
                    <span className="label">Clock &amp; RFID</span>
                    <span className={`val${!device.timeValid || !device.rfidReaderOk ? " danger-text" : ""}`}>
                      {device.timeValid ? "Clock synced" : "Clock invalid"}
                    </span>
                    <span className={`sub mono${!device.rfidReaderOk ? " danger-text" : ""}`}>
                      {device.rfidReaderOk ? "RFID reader OK" : "RFID reader fault"}
                    </span>
                  </div>
                  <div className="tower-cell">
                    <span className="label">Tower mode</span>
                    <span className={`val${device.maintenanceMode ? " danger-text" : ""}`}>
                      {device.maintenanceMode ? "Maintenance" : "Normal"}
                    </span>
                    <span className="sub mono">
                      {device.boxCount || equipment.length} / {MAX_BOXES} bays
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {visibleBoxes.length === 0 ? (
        <EmptyState
          icon={<IconBox size={24} />}
          title="No boxes registered"
          hint="Add boxes on the Equipment page. Sensor readings will appear here once the tower publishes them."
        />
      ) : (
        <div className="box-grid box-grid--2x2">
          {visibleBoxes.map((item) => {
            const sensor = sensorState(item);
            const lastEvent = lastEventByBox.get(item.id);
            const overdue = isOverdue(item, now);
            const isAlert = overdue || item.status === EQUIPMENT_STATUS.MISSING;
            const hwFault = item.hardwareFault === true || item.sensorOk === false || item.ledOk === false;
            const ledTone = hwFault
              ? "amber"
              : isAlert
                ? "red"
                : item.status === EQUIPMENT_STATUS.AVAILABLE
                  ? "green"
                  : item.status === EQUIPMENT_STATUS.MAINTENANCE
                    ? "amber"
                    : "neutral";
            const bayCode = `BOX ${String(item.boxNumber || 0).padStart(2, "0")}`;
            const sensorLabel =
              item.sensorOk === false
                ? "Fault"
                : sensor.occupied === "present"
                  ? "Occupied"
                : sensor.occupied === "empty"
                  ? "Empty"
                  : sensor.occupied === "missing"
                    ? "Missing"
                    : "Unknown";
            const lockLabel =
              item.status === EQUIPMENT_STATUS.BORROWED
                ? "Unlocked"
                : item.status === EQUIPMENT_STATUS.MAINTENANCE || item.status === EQUIPMENT_STATUS.INACTIVE
                  ? "Bypassed"
                  : "Locked";
            const mismatch =
              (lockLabel === "Locked" && sensor.occupied === "empty") ||
              (lockLabel === "Unlocked" && sensor.occupied === "present");
            const syncLabel = mismatch
              ? "Mismatch"
              : lockLabel === "Locked" && sensor.occupied === "present"
                ? "Verified"
                : lockLabel === "Unlocked" && sensor.occupied === "empty"
                  ? "Checked out"
                  : "Unknown";
            const healthHeadline =
              hwFault
                ? "Under Maintenance (sensor/LED fault)"
                : item.status === EQUIPMENT_STATUS.MISSING
                ? "Alert · Item Missing"
                : overdue
                  ? "Alert · Bay Overdue"
                  : item.status === EQUIPMENT_STATUS.MAINTENANCE
                    ? "Maintenance Mode"
                    : item.status === EQUIPMENT_STATUS.INACTIVE
                      ? "Bay Disabled"
                      : mismatch
                        ? "Attention · Sensor Mismatch"
                        : item.status === EQUIPMENT_STATUS.BORROWED
                          ? "In Use (Normal)"
                          : "Bay Healthy";
            const shortTag = item.itemTagUid ? `…${item.itemTagUid.slice(-4)}` : "No tag";

            return (
              <div key={item.id} className={`box-card box-monitor-card${isAlert ? " is-overdue" : ""}`}>
                <div className="box-card-head">
                  <span className="box-bay-code mono">{bayCode}</span>
                  <div className="box-meta-top">
                    <span className={`box-led box-led--${ledTone}`} aria-hidden="true" />
                    <StatusPill equipment={item} now={now} />
                  </div>
                </div>

                <div className="box-monitor-body">
                  <EquipmentThumb equipment={item} />
                  <div className="box-monitor-title">
                    <span className="name">{healthHeadline}</span>
                    <span className="box-micro mono">
                      {item.name || "Unnamed item"}
                      {item.itemId ? ` · ${item.itemId}` : ""}
                    </span>
                  </div>

                  <div className="box-hw-grid">
                    <div className="box-hw-cell">
                      <span className="label">Solenoid Lock</span>
                      <span className="val">{lockLabel}</span>
                    </div>
                    <div className="box-hw-cell">
                      <span className="label">Bay Sensor</span>
                      <span className="val">{sensorLabel}</span>
                    </div>
                    <div className="box-hw-cell">
                      <span className="label">Lock–Sensor</span>
                      <span className={`val${mismatch ? " danger-text" : ""}`}>
                        {syncLabel}
                      </span>
                    </div>
                  </div>

                  <div className="box-monitor-foot mono">
                    <span title={sensor.updatedAt ? formatDateTime(sensor.updatedAt) : undefined}>
                      Last checked {sensor.updatedAt ? relativeAge(sensor.updatedAt, now) : "—"} · RFID {shortTag}
                    </span>
                    <span>
                      {item.status === EQUIPMENT_STATUS.BORROWED
                        ? `Held by ${item.borrowedByName || "Unknown"}`
                        : lastEvent
                          ? `${lastEvent.type} · ${relativeAge(lastEvent.timestamp, now)}`
                          : "No events"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
