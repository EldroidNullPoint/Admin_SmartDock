import { useEffect, useMemo, useState } from "react";
import { where } from "firebase/firestore";
import { useCollection } from "./useCollection";
import { useLoanHelpers } from "./policyContext";
import { ALERT_BADGE_WINDOW_HOURS } from "../config/policy";
import { CAMERA_EVENT_TYPES, EQUIPMENT_STATUS } from "../config/operations";
import { TXN_ALERT } from "../utils/loan";
import { INCIDENT_KIND, incidentKey } from "../utils/incidents";

const num = (v) => {
  if (v && typeof v.toMillis === "function") return v.toMillis();
  return typeof v === "number" ? v : Number(v) || 0;
};

// Stable query instance: useCollection re-subscribes whenever `filter` changes.
const CAMERA_EVENT_FILTER = where("eventType", "in", Object.values(CAMERA_EVENT_TYPES));

const mapEquipment = (d) => ({
  ...d,
  name: d.name || "",
  category: d.category || "",
  status: d.status || EQUIPMENT_STATUS.AVAILABLE,
  borrowedBy: d.borrowedBy || "",
  borrowedByName: d.borrowedByName || "",
  boxNumber: num(d.boxNumber),
  borrowedAt: num(d.borrowedAt),
  dueAt: num(d.dueAt),
  deviceId: d.deviceId || "",
  itemId: d.itemId || "",
  itemTagUid: d.itemTagUid || "",
  allowedDurationMinutes: num(d.allowedDurationMinutes),
  occupied: typeof d.occupied === "boolean" ? d.occupied : null,
  lastUpdatedAt: num(d.lastUpdatedAt),
  createdAt: num(d.createdAt),
  updatedAt: num(d.updatedAt),
});

const mapUser = (d) => ({
  ...d,
  uid: d.uid || d.id,
  firstName: d.firstName || "",
  lastName: d.lastName || "",
  email: d.email || "",
  provider: d.provider || "email",
  rfidCardUid: d.rfidCardUid || "",
  notificationsEnabled: d.notificationsEnabled !== false,
  createdAt: num(d.createdAt),
  flagged: d.flagged === true,
  flagReason: d.flagReason || "",
  flaggedAt: num(d.flaggedAt),
  accountStatus: d.accountStatus || (d.rfidCardUid ? "ACTIVE" : "REGISTERED_PENDING_VERIFICATION"),
  accountStatusReason: d.accountStatusReason || "",
  accountStatusUpdatedAt: num(d.accountStatusUpdatedAt),
  rfidStatus: d.rfidStatus || (d.rfidCardUid ? "ACTIVE" : "NONE"),
  rfidStatusReason: d.rfidStatusReason || "",
  rfidAssignedAt: num(d.rfidAssignedAt),
  wrongBoxWarnings: num(d.wrongBoxWarnings),
  wrongBoxLastAt: num(d.wrongBoxLastAt),
  wrongBoxLastBoxNumber: num(d.wrongBoxLastBoxNumber),
  wrongBoxLastExpectedBoxNumber: num(d.wrongBoxLastExpectedBoxNumber),
  blockedReason: d.blockedReason || "",
  blockedAt: num(d.blockedAt),
});

const mapTransaction = (d) => ({
  ...d,
  uid: d.uid || "",
  userName: d.userName || "",
  equipmentId: d.equipmentId || "",
  equipmentName: d.equipmentName || "",
  itemId: d.itemId || "",
  itemTagUid: d.itemTagUid || "",
  expectedItemId: d.expectedItemId || "",
  boxNumber: num(d.boxNumber),
  expectedBoxNumber: num(d.expectedBoxNumber ?? d.expectedBoxId),
  actualBoxNumber: num(d.actualBoxNumber),
  rfidUidMasked: d.rfidUidMasked || "",
  type: d.type || "",
  status: d.status || "",
  source: d.source || "",
  eventId: d.eventId || "",
  sessionId: d.sessionId || "",
  deviceId: d.deviceId || "",
  imagePath: d.imagePath || "",
  imageStatus: d.imageStatus || "NOT_REQUIRED",
  timestamp: num(d.timestamp),
  note: d.note || "",
});

const mapNotification = (d) => ({
  ...d,
  uid: d.uid || "",
  type: d.type || "",
  title: d.title || "",
  body: d.body || "",
  equipmentId: d.equipmentId || "",
  equipmentName: d.equipmentName || "",
  boxNumber: num(d.boxNumber),
  read: d.read === true,
  createdAt: num(d.createdAt),
});

/** Re-renders every 30 s so "Due in 3h 20m" labels stay fresh. */
export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function useEquipment() {
  const res = useCollection("equipment", {
    mapDoc: mapEquipment,
    sort: (a, b) => (a.boxNumber || 999) - (b.boxNumber || 999) || a.id.localeCompare(b.id),
  });
  const now = useNow();
  const { isOverdue, isEscalated, dueState } = useLoanHelpers();
  const stats = useMemo(() => {
    const total = res.docs.length;
    const borrowed = res.docs.filter((e) => e.status === EQUIPMENT_STATUS.BORROWED);
    const available = res.docs.filter(
      (e) => e.status === EQUIPMENT_STATUS.AVAILABLE && e.occupied !== false
    );
    const overdue = borrowed.filter((e) => isOverdue(e, now));
    const escalated = overdue.filter((e) => isEscalated(e, now));
    const dueSoon = borrowed.filter((e) => dueState(e.dueAt, now) === "DUE_SOON");
    return {
      total,
      available: available.length,
      borrowed: borrowed.length,
      maintenance: res.docs.filter((e) => e.status === EQUIPMENT_STATUS.MAINTENANCE).length,
      missing: res.docs.filter((e) => e.status === EQUIPMENT_STATUS.MISSING).length,
      inactive: res.docs.filter((e) => e.status === EQUIPMENT_STATUS.INACTIVE).length,
      overdue: overdue.length,
      escalated: escalated.length,
      dueSoon: dueSoon.length,
      overdueItems: overdue.sort((a, b) => a.dueAt - b.dueAt),
      borrowedItems: borrowed,
    };
  }, [res.docs, now, isOverdue, isEscalated, dueState]);
  return { ...res, stats, now };
}

export function useUsers() {
  return useCollection("users", {
    mapDoc: mapUser,
    sort: (a, b) =>
      (a.lastName || a.email).localeCompare(b.lastName || b.email) ||
      a.firstName.localeCompare(b.firstName),
  });
}

/** Newest first; single-field index only (auto-managed by Firestore). */
export function useTransactions(limitTo = 1000) {
  return useCollection("transactions", {
    mapDoc: mapTransaction,
    orderByField: "timestamp",
    limitTo,
  });
}

export function useAdminActions(limitTo = 200) {
  return useCollection("adminActions", {
    mapDoc: (d) => ({
      ...d,
      action: d.action || "",
      actorUid: d.actorUid || "",
      actorEmail: d.actorEmail || "",
      targetType: d.targetType || "",
      targetId: d.targetId || "",
      reason: d.reason || "",
      timestamp: num(d.timestamp),
    }),
    orderByField: "timestamp",
    limitTo,
  });
}

export function useExtensionRequests() {
  return useCollection("extensionRequests", {
    mapDoc: (d) => ({
      ...d,
      borrowerUid: d.uid || d.borrowerUid || "",
      equipmentId: d.equipmentId || "",
      reason: d.reason || "",
      decision: (d.status || d.decision || "pending").toUpperCase(),
      requestedDurationMinutes: num(d.requestedMinutes ?? d.requestedDurationMinutes),
      requestedAt: num(d.requestedAt),
      currentDueAt: num(d.currentDueAt),
      reviewedAt: num(d.reviewedAt),
    }),
    sort: (a, b) => a.requestedAt - b.requestedAt,
  });
}

export function useNotifications() {
  return useCollection("notifications", {
    mapDoc: mapNotification,
    sort: (a, b) => b.createdAt - a.createdAt,
  });
}

/** Tower / ESP32 heartbeat documents (`devices/{deviceId}`). */
export function useDevices() {
  return useCollection("devices", {
    mapDoc: (d) => ({
      ...d,
      name: d.name || d.id,
      status: d.status || "",
      firmwareVersion: d.firmwareVersion || "",
      ipAddress: d.ipAddress || "",
      boxCount: num(d.boxCount),
      wifiRssi: num(d.wifiRssi),
      freeHeap: num(d.freeHeap),
      sensorMask: num(d.sensorMask),
      timeValid: d.timeValid !== false,
      rfidReaderOk: d.rfidReaderOk !== false,
      alarmActive: d.alarmActive === true,
      authorizationActive: d.authorizationActive === true,
      invalidScans: num(d.invalidScans),
      lastSecurityCode: d.lastSecurityCode || "",
      maintenanceMode: d.maintenanceMode === true,
      lastSeenAt: num(d.lastSeenAt),
    }),
    sort: (a, b) => a.name.localeCompare(b.name),
  });
}

/** Camera service health document (`cameraHealth/camera-01`). */
export function useCameraHealth() {
  const res = useCollection("cameraHealth", {
    mapDoc: (d) => ({
      ...d,
      cameraId: d.cameraId || d.id,
      cameraConnected: d.cameraConnected === true,
      serialConnected: d.serialConnected === true,
      firebaseStatus: d.firebaseStatus || "",
      recording: d.recording === true,
      currentSegment: d.currentSegment || "",
      retentionDays: num(d.retentionDays),
      surveillanceRetentionDays: num(d.surveillanceRetentionDays),
      surveillanceEnabled: d.surveillanceEnabled === true,
      updatedAt: num(d.updatedAt),
    }),
  });
  return { ...res, health: res.docs[0] || null };
}

/** Admin review records for incidents, keyed by the incident document id. */
export function useIncidentReviews() {
  return useCollection("incidentReviews", {
    mapDoc: (d) => ({
      ...d,
      status: d.status || "NEW",
      note: d.note || "",
      reviewedBy: d.reviewedBy || "",
      reviewedByEmail: d.reviewedByEmail || "",
      reviewedAt: num(d.reviewedAt),
    }),
  });
}

/** Camera-service evidence records (written by SmartDock Snek). */
export function useCameraEvents() {
  return useCollection("cameraEvents", {
    filter: CAMERA_EVENT_FILTER,
    mapDoc: (d) => ({
      ...d,
      eventType: d.eventType || "",
      incidentCode: d.incidentCode || "",
      action: d.action || "",
      reason: d.reason || "",
      transactionEventId: d.transactionEventId || "",
      itemId: d.itemId || "",
      boxNumber: num(d.boxNumber),
      expectedBoxNumber: num(d.expectedBoxNumber ?? d.expectedBoxId),
      rfidUidMasked: d.rfidUidMasked || "",
      userName: d.userName || "",
      photoAvailable: d.photoAvailable === true,
      captureStatus: d.captureStatus || "",
      captureReason: d.captureReason || "",
      syncedAt: num(d.syncedAt?.toMillis ? d.syncedAt.toMillis() : d.syncedAt),
      eventTime: Date.parse(d.time) || 0,
    }),
    sort: (a, b) => (b.eventTime || b.syncedAt) - (a.eventTime || a.syncedAt),
  });
}

/** Sidebar badge: recent unauthorized-removal alerts that are not archived. */
export function useAlertCount(transactions, now, archivedKeys = null) {
  return useMemo(() => {
    const windowStart = now - ALERT_BADGE_WINDOW_HOURS * 60 * 60 * 1000;
    return transactions.filter(
      (t) =>
        t.type === TXN_ALERT &&
        t.timestamp >= windowStart &&
        !archivedKeys?.has(incidentKey(INCIDENT_KIND.TRANSACTION, t.id)),
    ).length;
  }, [transactions, now, archivedKeys]);
}

// Borrower-submitted incident reports ("Report a Happening").
export function useUserReports() {
  return useCollection("userReports", {
    mapDoc: (d) => ({
      ...d,
      uid: d.uid || "",
      userName: d.userName || "",
      email: d.email || "",
      category: d.category || "OTHER",
      description: d.description || "",
      status: d.status || "NEW",
      boxNumber: num(d.boxNumber),
      occurredAt: num(d.occurredAt),
      createdAt: num(d.createdAt),
      reviewedAt: num(d.reviewedAt),
      adminNotes: d.adminNotes || "",
      resolution: d.resolution || "",
      reviewedByEmail: d.reviewedByEmail || "",
    }),
  });
}

export function useRfidLossReports() {
  return useCollection("rfidLossReports", {
    sort: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    mapDoc: (d) => ({ ...d, createdAt: num(d.createdAt), reviewedAt: num(d.reviewedAt) }),
  });
}
