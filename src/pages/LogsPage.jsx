import { useMemo, useState } from "react";
import { useAdminActions, useCameraEvents, useDevices, useTransactions } from "../hooks/useData";
import { usePagination } from "../hooks/usePagination";
import { DEVICE_OFFLINE_AFTER_MINUTES, MAX_BOXES } from "../config/operations";
import { formatDateTime } from "../utils/loan";
import { downloadText, toCsv } from "../utils/csv";
import { EmptyState, ErrorCard, PageLoading, Pagination } from "../components/ui";
import { IconDownload, IconSearch, IconTerminal } from "../components/ui/Icons";

function classifyTransaction(t) {
  const src = (t.source || "").toUpperCase();
  const type = (t.type || "").toUpperCase();
  const note = (t.note || "").toLowerCase();
  if (note.includes("buzzer") || note.includes("alarm")) {
    return { subsystem: "BUZZER", level: "ALERT" };
  }
  if (src.includes("SENSOR") || note.includes("door") || note.includes("bay")) {
    return { subsystem: "SENSOR", level: type === "ALERT" ? "ALERT" : "INFO" };
  }
  if (src.includes("RFID") || t.rfidUidMasked) {
    return { subsystem: "RFID", level: type === "ALERT" ? "WARN" : "INFO" };
  }
  if (type === "OVERDUE") return { subsystem: "LOAN", level: "WARN" };
  if (type === "ALERT") return { subsystem: "SENSOR", level: "ALERT" };
  return { subsystem: "SYSTEM", level: "INFO" };
}

export default function LogsPage() {
  const { docs: transactions, loading, error } = useTransactions(500);
  const { docs: cameraEvents } = useCameraEvents();
  const { docs: devices } = useDevices();
  const { docs: adminActions } = useAdminActions(100);

  const [search, setSearch] = useState("");
  const [subsystem, setSubsystem] = useState("all");
  const [level, setLevel] = useState("all");
  const [boxFilter, setBoxFilter] = useState("all");

  const entries = useMemo(() => {
    const list = [];

    transactions.forEach((t) => {
      const { subsystem: sub, level: lvl } = classifyTransaction(t);
      const actor = t.userName ? ` · ${t.userName}` : "";
      const rfid = t.rfidUidMasked ? ` (${t.rfidUidMasked})` : "";
      list.push({
        id: `txn-${t.id}`,
        ts: t.timestamp || 0,
        level: lvl,
        subsystem: sub,
        source: t.source || "TOWER",
        boxNumber: t.boxNumber || 0,
        target: t.boxNumber ? `BOX ${String(t.boxNumber).padStart(2, "0")}` : t.deviceId || "TOWER",
        message: `${(t.type || "EVENT").toUpperCase()}${actor}${rfid}${t.equipmentName ? ` · ${t.equipmentName}` : ""}${t.note ? ` — ${t.note}` : ""}`,
      });
    });

    cameraEvents.forEach((c) => {
      list.push({
        id: `cam-${c.id}`,
        ts: c.syncedAt || 0,
        level: "ALERT",
        subsystem: c.eventType?.includes("RFID") ? "RFID" : "CAMERA",
        source: "CAMERA_SVC",
        boxNumber: c.boxNumber || 0,
        target: c.boxNumber ? `BOX ${String(c.boxNumber).padStart(2, "0")}` : "TOWER",
        message: `${c.eventType || "CAPTURE"}${c.reason ? ` — ${c.reason}` : ""}${c.captureStatus ? ` [${c.captureStatus}]` : ""}`,
      });
    });

    devices.forEach((d) => {
      const offlineWindow = DEVICE_OFFLINE_AFTER_MINUTES * 60 * 1000;
      const isOffline = !d.lastSeenAt || Date.now() - d.lastSeenAt > offlineWindow;
      if (d.lastSeenAt) {
        list.push({
          id: `dev-hb-${d.id}`,
          ts: d.lastSeenAt,
          level: isOffline ? "ALERT" : "INFO",
          subsystem: "TOWER",
          source: d.id,
          boxNumber: 0,
          target: d.name || d.id,
          message: `ESP32 heartbeat ${isOffline ? "timed out (offline)" : "received"} · Wi-Fi ${d.wifiRssi || 0} dBm · Heap ${d.freeHeap ? `${Math.round(d.freeHeap / 1024)} KB` : "—"} · Mask 0b${(d.sensorMask || 0).toString(2).padStart(4, "0")}`,
        });
      }
      if (d.alarmActive) {
        list.push({
          id: `dev-alarm-${d.id}`,
          ts: d.lastSeenAt || Date.now(),
          level: "ALERT",
          subsystem: "BUZZER",
          source: d.id,
          boxNumber: 0,
          target: d.name || d.id,
          message: `Buzzer / alarm active (${d.lastSecurityCode || "SECURITY_TRIGGER"})`,
        });
      }
      if (!d.rfidReaderOk) {
        list.push({
          id: `dev-rfid-${d.id}`,
          ts: d.lastSeenAt || Date.now(),
          level: "ALERT",
          subsystem: "RFID",
          source: d.id,
          boxNumber: 0,
          target: d.name || d.id,
          message: "RFID reader fault reported by ESP32",
        });
      }
      if (d.invalidScans > 0) {
        list.push({
          id: `dev-inv-${d.id}`,
          ts: d.lastSeenAt || Date.now(),
          level: "WARN",
          subsystem: "RFID",
          source: d.id,
          boxNumber: 0,
          target: d.name || d.id,
          message: `${d.invalidScans} invalid RFID scan${d.invalidScans === 1 ? "" : "s"} recorded on reader`,
        });
      }
    });

    adminActions.forEach((a) => {
      list.push({
        id: `adm-${a.id}`,
        ts: a.timestamp || 0,
        level: "INFO",
        subsystem: "ADMIN",
        source: a.actorEmail || a.actorUid || "ADMIN",
        boxNumber: 0,
        target: a.targetId || a.targetType || "SYSTEM",
        message: `${(a.action || "ACTION").replaceAll("_", " ")}${a.reason ? ` — ${a.reason}` : ""}`,
      });
    });

    return list.sort((a, b) => b.ts - a.ts);
  }, [transactions, cameraEvents, devices, adminActions]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (subsystem !== "all" && entry.subsystem !== subsystem) return false;
      if (level !== "all" && entry.level !== level) return false;
      if (boxFilter === "tower" && entry.boxNumber > 0) return false;
      if (boxFilter !== "all" && boxFilter !== "tower" && String(entry.boxNumber) !== boxFilter) return false;
      if (q && !`${entry.subsystem} ${entry.source} ${entry.target} ${entry.message}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [entries, subsystem, level, boxFilter, search]);

  const { page, setPage, pageSize, totalItems, pageItems } = usePagination(rows, 15);

  const exportCsv = () => {
    const csv = toCsv(rows, [
      { key: "timestamp", label: "Timestamp", value: (r) => formatDateTime(r.ts) },
      { key: "level", label: "Level", value: (r) => r.level },
      { key: "subsystem", label: "Subsystem", value: (r) => r.subsystem },
      { key: "source", label: "Source", value: (r) => r.source },
      { key: "target", label: "Target", value: (r) => r.target },
      { key: "message", label: "Message", value: (r) => r.message },
    ]);
    downloadText(`smartdock-logs-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <div className="eq-console">
      <div className="eq-console-bar">
        <div className="input-wrap search">
          <input
            className="input"
            placeholder="Search sensors, RFID, buzzer, box or message…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="eye" style={{ pointerEvents: "none" }}>
            <IconSearch />
          </span>
        </div>

        <select className="select" style={{ minWidth: 145 }} aria-label="Filter by subsystem" value={subsystem} onChange={(e) => setSubsystem(e.target.value)}>
          <option value="all">All subsystems</option>
          <option value="SENSOR">Sensors</option>
          <option value="BUZZER">Buzzer / Alarm</option>
          <option value="RFID">RFID</option>
          <option value="CAMERA">Camera</option>
          <option value="TOWER">Tower / ESP32</option>
          <option value="LOAN">Extensions</option>
          <option value="ADMIN">Admin</option>
        </select>

        <select className="select" style={{ minWidth: 120 }} aria-label="Filter by level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="all">All levels</option>
          <option value="ALERT">Alert</option>
          <option value="WARN">Warning</option>
          <option value="INFO">Info</option>
        </select>

        <select className="select" style={{ minWidth: 120 }} aria-label="Filter by target" value={boxFilter} onChange={(e) => setBoxFilter(e.target.value)}>
          <option value="all">All targets</option>
          <option value="tower">Tower</option>
          {Array.from({ length: MAX_BOXES }, (_, i) => i + 1).map((n) => (
            <option key={n} value={String(n)}>
              Box {n}
            </option>
          ))}
        </select>

        <button type="button" className="btn btn-primary btn-sm" onClick={exportCsv} disabled={rows.length === 0}>
          <IconDownload size={16} />
          Export CSV
        </button>
      </div>

      {rows.length === 0 ? (
        <div style={{ padding: 24 }}>
          <EmptyState
            icon={<IconTerminal size={24} />}
            title="No logs match these filters"
            hint="Hardware, sensor, buzzer, RFID, and tower events appear here automatically."
          />
        </div>
      ) : (
        <div className="term-window">
          <div className="term-chrome mono">
            <div className="term-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="term-tab">log: smartdock-system</div>
            <span className="term-meta">{rows.length} entries</span>
          </div>
          <div className="term-body mono" role="log" aria-live="polite">
            {pageItems.map((entry) => {
              const lvlCls =
                entry.level === "ALERT"
                  ? " is-alert"
                  : entry.level === "WARN"
                    ? " is-warn"
                    : " is-info";
              return (
                <div key={entry.id} className={`term-line${lvlCls}`}>
                  <span className="term-ts">[{formatDateTime(entry.ts)}]</span>{" "}
                  <span className="term-sub">{entry.subsystem.padEnd(6, " ")}</span>{" "}
                  <span className="term-target">[{entry.target}]</span>{" "}
                  <span className="term-src">{entry.source}:</span>{" "}
                  <span className={`term-lvl${lvlCls}`}>{entry.level}</span>{" "}
                  <span className="term-msg">{entry.message}</span>
                </div>
              );
            })}
          </div>
          <Pagination
            page={page}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
