import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useDevices, useEquipment, useTransactions } from "../hooks/useData";
import { DEVICE_OFFLINE_AFTER_MINUTES, EQUIPMENT_STATUS, SENSOR_STALE_AFTER_MINUTES } from "../config/operations";
import { formatDateTime } from "../utils/loan";
import { EmptyState, ErrorCard, PageLoading, StatusPill } from "../components/ui";
import { IconBox, IconRefresh, IconShield } from "../components/ui/Icons";

const MINUTE = 60 * 1000;

function deviceState(device, now) {
  if (!device || !device.lastSeenAt) return { key: "unknown", label: "No heartbeat" };
  if (now - device.lastSeenAt <= DEVICE_OFFLINE_AFTER_MINUTES * MINUTE) {
    return { key: "online", label: "Online" };
  }
  return { key: "offline", label: "Offline" };
}

function sensorState(equipment, now) {
  const updatedAt = equipment.lastUpdatedAt;
  const age = updatedAt ? now - updatedAt : Infinity;
  const stale = !updatedAt || age > SENSOR_STALE_AFTER_MINUTES * MINUTE;
  let occupied = "unknown";
  if (typeof equipment.occupied === "boolean") {
    occupied = equipment.occupied ? "present" : "empty";
  } else if (equipment.status === EQUIPMENT_STATUS.BORROWED) occupied = "empty";
  else if ([EQUIPMENT_STATUS.AVAILABLE, EQUIPMENT_STATUS.MAINTENANCE].includes(equipment.status)) occupied = "present";
  else if (equipment.status === EQUIPMENT_STATUS.MISSING) occupied = "missing";
  return { stale, occupied, updatedAt, age };
}

export default function BoxesPage() {
  const { docs: equipment, now, loading, error } = useEquipment();
  const { docs: devices, error: devicesError } = useDevices();
  const { docs: transactions } = useTransactions(500);

  const deviceById = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);
  const lastEventByBox = useMemo(() => {
    const map = new Map();
    transactions.forEach((txn) => {
      if (!txn.equipmentId || map.has(txn.equipmentId)) return;
      map.set(txn.equipmentId, txn);
    });
    return map;
  }, [transactions]);

  const onlineDevices = devices.filter((d) => deviceState(d, now).key === "online").length;

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Box monitoring</h1>
          <p className="sub">
            Physical sensor state, device heartbeat and last event for each box ·{" "}
            {onlineDevices} of {devices.length} device{devices.length === 1 ? "" : "s"} online
          </p>
        </div>
        <div className="actions">
          <Link className="btn btn-outline" to="/incidents">
            <IconShield size={18} />
            Incidents
          </Link>
          <Link className="btn btn-primary" to="/equipment">
            <IconBox size={18} />
            Manage boxes
          </Link>
        </div>
      </div>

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
        <div className="table-wrap mb-16">
          <table className="table">
            <thead>
              <tr>
                <th>Device</th>
                <th>Status</th>
                <th>Last heartbeat</th>
                <th>Firmware</th>
                <th>IP address</th>
                <th>Wi-Fi</th>
                <th>Free heap</th>
                <th>Clock</th>
                <th>Health</th>
                <th>Boxes</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((device) => {
                const state = deviceState(device, now);
                return (
                  <tr key={device.id}>
                    <td className="bold">{device.name}</td>
                    <td>
                      <span className={`pill ${state.key === "online" ? "pill-available" : state.key === "offline" ? "pill-overdue" : "pill-outline"}`}>
                        {state.label}
                      </span>
                    </td>
                    <td className="muted">{device.lastSeenAt ? formatDateTime(device.lastSeenAt) : "—"}</td>
                    <td className="muted">{device.firmwareVersion || "—"}</td>
                    <td className="muted mono">{device.ipAddress || "—"}</td>
                    <td className="muted">{device.wifiRssi ? `${device.wifiRssi} dBm` : "—"}</td>
                    <td className="muted">{device.freeHeap ? `${Math.round(device.freeHeap / 1024)} KB` : "—"}</td>
                    <td className={device.timeValid ? "muted" : "danger-text"}>
                      {device.timeValid ? "Synced" : "Invalid"}
                    </td>
                    <td>
                      <span className={device.rfidReaderOk ? "muted" : "danger-text"}>
                        {device.rfidReaderOk ? "RFID ok" : "RFID fault"}
                      </span>
                      {device.alarmActive ? " · alarm" : ""}
                      {device.authorizationActive ? " · auth active" : ""}
                      {device.invalidScans > 0 ? ` · ${device.invalidScans} invalid scan${device.invalidScans === 1 ? "" : "s"}` : ""}
                      {device.lastSecurityCode ? ` · ${device.lastSecurityCode}` : ""}
                      {device.maintenanceMode ? " · maintenance" : ""}
                    </td>
                    <td>{device.boxCount || equipment.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {equipment.length === 0 ? (
        <EmptyState
          icon={<IconBox size={24} />}
          title="No boxes registered"
          hint="Add boxes on the Equipment page. Sensor readings will appear here once the tower publishes them."
        />
      ) : (
        <div className="box-grid">
          {equipment.map((item) => {
            const device = item.deviceId
              ? deviceById.get(item.deviceId)
              : devices.length === 1
                ? devices[0]
                : null;
            const deviceInfo = deviceState(device, now);
            const sensor = sensorState(item, now);
            const lastEvent = lastEventByBox.get(item.id);
            return (
              <div key={item.id} className={`box-card${item.status === EQUIPMENT_STATUS.BORROWED ? " is-overdue" : ""}`}>
                <div className="top">
                  <div>
                    <div className="box-no">Box {item.boxNumber}</div>
                    <div className="name">{item.name || "Unnamed item"}</div>
                  </div>
                  <StatusPill equipment={item} now={now} />
                </div>

                <div className="stack" style={{ gap: 8 }}>
                  <div className="detail-row">
                    <span className="k">Sensor</span>
                    <span className="v">
                      {sensor.occupied === "present" ? "Occupied — item present" : sensor.occupied === "empty" ? "Empty — item removed" : sensor.occupied === "missing" ? "Missing" : "Unknown"}
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="k">Sensor update</span>
                    <span className={`v${sensor.stale ? " danger-text" : ""}`}>
                      {sensor.updatedAt ? (
                        <>
                          {sensor.stale ? "Stale · " : "Fresh · "}
                          {formatDateTime(sensor.updatedAt)}
                        </>
                      ) : (
                        "No sensor update received"
                      )}
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="k">Device</span>
                    <span className={`v${deviceInfo.key === "offline" ? " danger-text" : ""}`}>
                      {device ? `${device.name} · ${deviceInfo.label}` : "Unknown"}
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="k">Borrower</span>
                    <span className="v">
                      {item.status === EQUIPMENT_STATUS.BORROWED ? item.borrowedByName || "Unknown borrower" : "—"}
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="k">Last event</span>
                    <span className="v">
                      {lastEvent ? `${lastEvent.type} · ${formatDateTime(lastEvent.timestamp)}` : "No event logged"}
                    </span>
                  </div>
                </div>

                {sensor.stale && (
                  <div className="meta danger-text">
                    <IconRefresh size={14} /> Sensor data is older than {SENSOR_STALE_AFTER_MINUTES} minutes or has never arrived.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
