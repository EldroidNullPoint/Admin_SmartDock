// Port of the Android app's LoanPolicy.kt + TimeFormat.kt.
// Every timestamp is a Unix epoch in milliseconds stored as a plain integer
// (never a Firestore Timestamp) so the borrower app and the security rules
// keep working with what the dashboard writes.

export const LOAN_DURATION_MS = 24 * 60 * 60 * 1000;
export const DUE_SOON_WINDOW_MS = 60 * 60 * 1000;
/** FR-07: an overdue loan is escalated once it is this far past its due time. */
export const GRACE_PERIOD_MS = 60 * 60 * 1000;

export const STATUS_AVAILABLE = "available";
export const STATUS_BORROWED = "borrowed";

export const TXN_BORROW = "borrow";
export const TXN_RETURN = "return";
export const TXN_OVERDUE = "overdue";
export const TXN_ALERT = "alert";

export const NOTIF_BORROW = "borrow";
export const NOTIF_RETURN = "return";
export const NOTIF_DUE_SOON = "due_soon";
export const NOTIF_OVERDUE = "overdue";

export const dueAtFor = (borrowedAt) => borrowedAt + LOAN_DURATION_MS;

export const isBorrowed = (e) => e?.status === STATUS_BORROWED;

export const isOverdue = (e, now = Date.now()) =>
  isBorrowed(e) && e.dueAt > 0 && now > e.dueAt;

export const isEscalated = (e, now = Date.now()) =>
  isOverdue(e, now) && now - e.dueAt > GRACE_PERIOD_MS;

export function dueState(dueAt, now = Date.now()) {
  if (!dueAt || dueAt <= 0) return "NO_DUE_DATE";
  if (now > dueAt) return "OVERDUE";
  if (dueAt - now <= DUE_SOON_WINDOW_MS) return "DUE_SOON";
  return "DUE_LATER";
}

/** "12m", "3h 20m", "2d 4h", "2d", "less than a minute" */
export function duration(ms) {
  const totalMinutes = Math.floor(Math.abs(ms) / 60000);
  if (totalMinutes < 1) return "less than a minute";
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

export function dueLabel(dueAt, now = Date.now()) {
  switch (dueState(dueAt, now)) {
    case "NO_DUE_DATE":
      return "No due time";
    case "OVERDUE":
      return `Overdue by ${duration(now - dueAt)}`;
    case "DUE_SOON":
      return "Due soon";
    default:
      return `Due in ${duration(dueAt - now)}`;
  }
}

/** "Sep 10, 3:12 PM" — same as the Android "MMM d, h:mm a" pattern. */
export function formatDateTime(ms) {
  if (!ms || ms <= 0) return "—";
  return new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDate(ms) {
  if (!ms || ms <= 0) return "—";
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Field update applied to equipment/{box} when the item goes back in its box. */
export const returnUpdate = () => ({
  status: STATUS_AVAILABLE,
  borrowedBy: "",
  borrowedByName: "",
  borrowedAt: 0,
  dueAt: 0,
});

/** Field update applied to equipment/{box} when a borrower takes the item. */
export const borrowUpdate = (uid, userName, now) => ({
  status: STATUS_BORROWED,
  borrowedBy: uid,
  borrowedByName: userName,
  borrowedAt: now,
  dueAt: dueAtFor(now),
});

/** New transactions/{autoId} document. */
export const transactionDoc = (equipment, uid, userName, type, now) => ({
  uid: uid || "",
  userName: userName || "",
  equipmentId: equipment.id,
  equipmentName: equipment.name || "",
  boxNumber: Number(equipment.boxNumber) || 0,
  type,
  timestamp: now,
});

/** Deterministic inbox id: one entry per loan and type. */
export const notificationId = (uid, equipmentId, borrowedAt, type) =>
  `${uid}_${equipmentId}_${borrowedAt}_${type}`;

function notificationDoc(equipment, uid, type, title, body, now) {
  return {
    uid,
    type,
    title,
    body,
    equipmentId: equipment.id,
    equipmentName: equipment.name || "",
    boxNumber: Number(equipment.boxNumber) || 0,
    read: false,
    createdAt: now,
  };
}

/** Borrow / return confirmation for the borrower's inbox. */
export function eventNotification(equipment, uid, type, now) {
  const name = equipment.name || "Equipment";
  if (type === NOTIF_BORROW) {
    return notificationDoc(
      equipment,
      uid,
      type,
      `Borrowed ${name}`,
      `Taken from Box ${equipment.boxNumber}. Please return it by ${formatDateTime(dueAtFor(now))}.`,
      now,
    );
  }
  return notificationDoc(
    equipment,
    uid,
    type,
    `Returned ${name}`,
    `Placed back in Box ${equipment.boxNumber}. Thanks for returning it.`,
    now,
  );
}

/** Due-soon / overdue reminder, identical wording to the phone's reminders. */
export function reminderNotification(equipment, uid, type, now) {
  const name = equipment.name || "Equipment";
  if (type === NOTIF_OVERDUE) {
    return notificationDoc(
      equipment,
      uid,
      type,
      `Overdue: ${name}`,
      `${dueLabel(equipment.dueAt, now)}. Return it to Box ${equipment.boxNumber} as soon as possible.`,
      now,
    );
  }
  return notificationDoc(
    equipment,
    uid,
    type,
    `Due soon: ${name}`,
    `Due at ${formatDateTime(equipment.dueAt)}. Please return it to Box ${equipment.boxNumber}.`,
    now,
  );
}

export const fullName = (u) =>
  [u?.firstName, u?.lastName].filter((s) => s && s.trim()).join(" ") || u?.email || "Unknown";

export const initials = (u) => {
  const a = (u?.firstName || "").trim()[0] || "";
  const b = (u?.lastName || "").trim()[0] || "";
  return (a + b).toUpperCase() || (u?.email || "?")[0].toUpperCase();
};
