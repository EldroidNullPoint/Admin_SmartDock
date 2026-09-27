import { useEffect, useMemo, useState } from "react";
import { useCollection } from "./useCollection";
import { isEscalated, isOverdue, TXN_ALERT, dueState } from "../utils/loan";

const num = (v) => (typeof v === "number" ? v : Number(v) || 0);

const mapEquipment = (d) => ({
  ...d,
  name: d.name || "",
  category: d.category || "",
  status: d.status || "available",
  borrowedBy: d.borrowedBy || "",
  borrowedByName: d.borrowedByName || "",
  boxNumber: num(d.boxNumber),
  borrowedAt: num(d.borrowedAt),
  dueAt: num(d.dueAt),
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
});

const mapTransaction = (d) => ({
  ...d,
  uid: d.uid || "",
  userName: d.userName || "",
  equipmentId: d.equipmentId || "",
  equipmentName: d.equipmentName || "",
  boxNumber: num(d.boxNumber),
  type: d.type || "",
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
    sort: (a, b) => a.boxNumber - b.boxNumber || a.id.localeCompare(b.id),
  });
  const now = useNow();
  const stats = useMemo(() => {
    const total = res.docs.length;
    const borrowed = res.docs.filter((e) => e.status === "borrowed");
    const overdue = borrowed.filter((e) => isOverdue(e, now));
    const escalated = overdue.filter((e) => isEscalated(e, now));
    const dueSoon = borrowed.filter((e) => dueState(e.dueAt, now) === "DUE_SOON");
    return {
      total,
      available: total - borrowed.length,
      borrowed: borrowed.length,
      overdue: overdue.length,
      escalated: escalated.length,
      dueSoon: dueSoon.length,
      overdueItems: overdue.sort((a, b) => a.dueAt - b.dueAt),
      borrowedItems: borrowed,
    };
  }, [res.docs, now]);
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

/** Sidebar badge: overdue loans + unauthorized-removal alerts from the last 24 h. */
export function useAlertCount(equipmentStats, transactions, now) {
  return useMemo(() => {
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const recentAlerts = transactions.filter((t) => t.type === TXN_ALERT && t.timestamp >= dayAgo);
    return equipmentStats.overdue + recentAlerts.length;
  }, [equipmentStats.overdue, transactions, now]);
}
