import {
  collection,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import {
  MAINTENANCE_DEFAULT_MESSAGE,
  defaultMaintenanceAnnouncement,
} from "../config/maintenance";

function actor() {
  return {
    uid: auth.currentUser?.uid || "",
    email: auth.currentUser?.email || "",
  };
}

/** Enables/disables maintenance mode immediately and writes an audit entry. */
export async function setMaintenanceMode(enabled, message = MAINTENANCE_DEFAULT_MESSAGE) {
  const now = Date.now();
  const admin = actor();
  const maintenanceRef = doc(db, "maintenance", "status");
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(maintenanceRef);
    const previous = existing.exists() ? existing.data() : {};
    tx.set(
      maintenanceRef,
      {
        enabled: Boolean(enabled),
        message: (message || MAINTENANCE_DEFAULT_MESSAGE).trim(),
        updatedAt: now,
        updatedBy: admin.uid,
        updatedByEmail: admin.email,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    tx.set(doc(collection(db, "adminActions")), {
      action: "maintenance_toggled",
      actorUid: admin.uid,
      actorEmail: admin.email,
      targetType: "maintenance",
      targetId: "status",
      reason: enabled ? "Maintenance mode enabled." : "Maintenance mode disabled.",
      previousState: { enabled: previous.enabled === true },
      resultingState: { enabled: Boolean(enabled) },
      timestamp: now,
    });
  });
}

/**
 * Ends any active maintenance immediately - manual enabled flag AND any
 * scheduled window (whether upcoming or currently active). Audit-logged.
 */
export async function endMaintenanceNow() {
  const now = Date.now();
  const admin = actor();
  const maintenanceRef = doc(db, "maintenance", "status");
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(maintenanceRef);
    const previous = existing.exists() ? existing.data() : {};
    tx.set(
      maintenanceRef,
      {
        enabled: false,
        scheduledStartAt: 0,
        scheduledEndAt: 0,
        announcement: "",
        scheduleId: "",
        scheduledAt: 0,
        scheduledBy: "",
        scheduledByEmail: "",
        updatedAt: now,
        updatedBy: admin.uid,
        updatedByEmail: admin.email,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    tx.set(doc(collection(db, "adminActions")), {
      action: "maintenance_toggled",
      actorUid: admin.uid,
      actorEmail: admin.email,
      targetType: "maintenance",
      targetId: "status",
      reason: "Maintenance ended by administrator (manual and/or scheduled).",
      previousState: {
        enabled: previous.enabled === true,
        scheduledStartAt: Number(previous.scheduledStartAt) || 0,
        scheduledEndAt: Number(previous.scheduledEndAt) || 0,
      },
      resultingState: { enabled: false, scheduledStartAt: 0, scheduledEndAt: 0 },
      timestamp: now,
    });
  });
}

/**
 * Schedules a future maintenance window and announces it to every borrower.
 * The tower and borrower apps activate maintenance automatically when
 * `scheduledStartAt` is reached and leave it when `scheduledEndAt` passes
 * (or when an admin ends it manually if no end was set).
 */
export async function scheduleMaintenance({ startAt, endAt = 0, message = "" }) {
  if (!Number.isFinite(startAt) || startAt <= 0) {
    throw new Error("Choose a valid maintenance start date and time.");
  }
  if (endAt && endAt <= startAt) {
    throw new Error("The maintenance end time must be after the start time.");
  }
  const now = Date.now();
  const admin = actor();
  const scheduleId = `maint-${startAt}-${now}`;
  const announcement =
    (message || "").trim() || defaultMaintenanceAnnouncement(startAt, endAt);
  const maintenanceRef = doc(db, "maintenance", "status");

  await runTransaction(db, async (tx) => {
    const existing = await tx.get(maintenanceRef);
    const previous = existing.exists() ? existing.data() : {};
    tx.set(
      maintenanceRef,
      {
        scheduledStartAt: startAt,
        scheduledEndAt: endAt || 0,
        announcement: announcement.slice(0, 500),
        scheduleId,
        scheduledBy: admin.uid,
        scheduledByEmail: admin.email,
        scheduledAt: now,
        updatedAt: now,
        updatedBy: admin.uid,
        updatedByEmail: admin.email,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    tx.set(doc(collection(db, "adminActions")), {
      action: "maintenance_scheduled",
      actorUid: admin.uid,
      actorEmail: admin.email,
      targetType: "maintenance",
      targetId: "status",
      reason: `Maintenance scheduled for ${new Date(startAt).toLocaleString()}${
        endAt ? ` - ${new Date(endAt).toLocaleString()}` : ""
      }.`,
      previousState: {
        scheduledStartAt: Number(previous.scheduledStartAt) || 0,
        scheduledEndAt: Number(previous.scheduledEndAt) || 0,
      },
      resultingState: { scheduledStartAt: startAt, scheduledEndAt: endAt || 0 },
      timestamp: now,
    });
  });

  // Announcement: one in-app notification per borrower account.
  try {
    const usersSnap = await getDocs(collection(db, "users"));
    const recipients = usersSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((u) => u.notificationsEnabled !== false);
    const title = "Scheduled SmartDock maintenance";
    const body = announcement.slice(0, 500);
    let batch = writeBatch(db);
    let count = 0;
    for (const u of recipients) {
      batch.set(doc(collection(db, "notifications")), {
        uid: u.id,
        type: "maintenance",
        title,
        body,
        equipmentId: "",
        equipmentName: "",
        boxNumber: 0,
        read: false,
        scheduleId,
        createdAt: now,
      });
      count += 1;
      if (count % 400 === 0) {
        await batch.commit();
        batch = writeBatch(db);
      }
    }
    if (count % 400 !== 0) await batch.commit();
  } catch (error) {
    console.error("maintenance announcement failed", error);
    throw new Error(
      "Maintenance was scheduled, but the borrower announcement could not be sent: " +
        (error?.message || "unknown error"),
    );
  }
  return { scheduleId, announcement };
}

/** Cancels a pending/active schedule without changing manual maintenance. */
export async function cancelMaintenanceSchedule() {
  const now = Date.now();
  const admin = actor();
  const maintenanceRef = doc(db, "maintenance", "status");
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(maintenanceRef);
    const previous = existing.exists() ? existing.data() : {};
    tx.set(
      maintenanceRef,
      {
        scheduledStartAt: 0,
        scheduledEndAt: 0,
        announcement: "",
        scheduleId: "",
        scheduledAt: 0,
        scheduledBy: "",
        scheduledByEmail: "",
        updatedAt: now,
        updatedBy: admin.uid,
        updatedByEmail: admin.email,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    tx.set(doc(collection(db, "adminActions")), {
      action: "maintenance_schedule_cancelled",
      actorUid: admin.uid,
      actorEmail: admin.email,
      targetType: "maintenance",
      targetId: "status",
      reason: "Scheduled maintenance cancelled.",
      previousState: {
        scheduledStartAt: Number(previous.scheduledStartAt) || 0,
        scheduledEndAt: Number(previous.scheduledEndAt) || 0,
      },
      resultingState: { scheduledStartAt: 0, scheduledEndAt: 0 },
      timestamp: now,
    });
  });
}
