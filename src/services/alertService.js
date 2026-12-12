// FR-04 / FR-06 / FR-07: alerts, reminders and escalation from the admin side.
import { addDoc, collection, doc, getDoc, setDoc, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase";
import {
  NOTIF_OVERDUE,
  TXN_ALERT,
  TXN_OVERDUE,
  notificationId,
  reminderNotification,
  transactionDoc,
} from "../utils/loan";

/**
 * Drops an "Overdue" reminder in the borrower's inbox. Uses the same
 * deterministic id as the phone's DueCheckWorker, so a loan is only ever
 * reminded once. Returns false when the reminder already existed.
 */
export async function sendOverdueReminder(equipment) {
  if (!equipment.borrowedBy) throw new Error("NOT_BORROWED");
  const id = notificationId(equipment.borrowedBy, equipment.id, equipment.borrowedAt, NOTIF_OVERDUE);
  const existing = await getDoc(doc(db, "notifications", id));
  if (existing.exists()) return false;
  await setDoc(doc(db, "notifications", id), reminderNotification(equipment, equipment.borrowedBy, NOTIF_OVERDUE, Date.now()));
  return true;
}

/**
 * FR-07 escalation: flag the borrower account and log an "overdue" row.
 * The transaction id is deterministic per loan so re-escalating is idempotent.
 */
export async function escalateOverdue(equipment, reason) {
  if (!equipment.borrowedBy) throw new Error("NOT_BORROWED");
  const now = Date.now();
  const batch = writeBatch(db);
  batch.update(doc(db, "users", equipment.borrowedBy), {
    flagged: true,
    flagReason: reason || `Overdue: ${equipment.name} (Box ${equipment.boxNumber})`,
    flaggedAt: now,
  });
  // transactions are append-only, so only create the log row the first time.
  const logRef = doc(db, "transactions", `overdue_${equipment.id}_${equipment.borrowedAt}`);
  const log = await getDoc(logRef);
  if (!log.exists()) {
    batch.set(logRef, transactionDoc(equipment, equipment.borrowedBy, equipment.borrowedByName, TXN_OVERDUE, now));
  }
  const reminderId = notificationId(equipment.borrowedBy, equipment.id, equipment.borrowedAt, NOTIF_OVERDUE);
  const reminder = await getDoc(doc(db, "notifications", reminderId));
  if (!reminder.exists()) {
    batch.set(doc(db, "notifications", reminderId), reminderNotification(equipment, equipment.borrowedBy, NOTIF_OVERDUE, now));
  }
  const auditRef = doc(db, "adminActions", `overdue_flag_${equipment.id}_${equipment.borrowedAt}`);
  const existingAudit = await getDoc(auditRef);
  if (!existingAudit.exists()) {
    batch.set(auditRef, {
      action: "borrower_flagged",
      actorUid: auth.currentUser?.uid || "",
      actorEmail: auth.currentUser?.email || "",
      targetType: "user",
      targetId: equipment.borrowedBy,
      reason: `Overdue escalation: ${equipment.name} (Box ${equipment.boxNumber})`,
      previousState: { flagged: false },
      resultingState: { flagged: true },
      timestamp: now,
    });
  }
  await batch.commit();
}

/** Manual unauthorized-removal / security event (what the tower will log). */
export async function logAlert({ equipment, user, note }) {
  await addDoc(collection(db, "transactions"), {
    ...transactionDoc(equipment, user?.uid || "", user ? `${user.firstName} ${user.lastName}`.trim() : "", TXN_ALERT, Date.now(), {
      source: "web",
      deviceId: equipment.deviceId || "",
      note: (note || "").trim(),
    }),
  });
}
