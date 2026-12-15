// Every equipment write the dashboard performs. Shapes mirror
// SmartDockRepository.kt / LoanPolicy.kt so the borrower app and the
// security rules accept them.
import {
  collection,
  deleteField,
  doc,
  getDoc,
  runTransaction,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import {
  NOTIF_RETURN,
  STATUS_AVAILABLE,
  STATUS_BORROWED,
  TXN_RETURN,
  eventNotification,
  notificationId,
  returnUpdate,
  transactionDoc,
} from "../utils/loan";
import { boxId } from "../utils/validators";
import { compressEquipmentImage } from "../utils/equipmentImageUpload";
import { EQUIPMENT_STATUS, MAX_BOXES } from "../config/operations";

const ref = (id) => doc(db, "equipment", id);

function auditRecord(action, targetId, reason, previousState, resultingState, now = Date.now()) {
  return {
    action,
    actorUid: auth.currentUser?.uid || "",
    actorEmail: auth.currentUser?.email || "",
    targetType: "equipment",
    targetId,
    reason,
    previousState,
    resultingState,
    timestamp: now,
  };
}

const EDITABLE_STATUSES = new Set([
  EQUIPMENT_STATUS.AVAILABLE,
  EQUIPMENT_STATUS.RESERVE,
  EQUIPMENT_STATUS.MAINTENANCE,
  EQUIPMENT_STATUS.MISSING,
  EQUIPMENT_STATUS.INACTIVE,
]);

/** Shape of a brand-new, empty box (accepted by the equipment create rule). */
const newBoxDoc = (name, category, boxNumber, status, allowedDurationMinutes, deviceId, now, itemId, itemTagUid) => ({
  name,
  category,
  boxNumber: Number(boxNumber),
  status,
  borrowedBy: "",
  borrowedByName: "",
  borrowedAt: 0,
  dueAt: 0,
  allowedDurationMinutes: Number(allowedDurationMinutes) || 0,
  deviceId: (deviceId || "").trim(),
  itemId: (itemId || "").trim(),
  itemTagUid: (itemTagUid || "").trim(),
  lastUpdatedAt: now,
  createdAt: now,
  updatedAt: now,
});

export async function addBox({ name, category, boxNumber, imageFile, status, allowedDurationMinutes, deviceId, itemId, itemTagUid }) {
  const parsedBoxNumber = Number(boxNumber);
  if (!Number.isInteger(parsedBoxNumber) || parsedBoxNumber < 0 || parsedBoxNumber > MAX_BOXES) {
    throw new Error("INVALID_BOX_NUMBER");
  }
  const now = Date.now();
  const isReserve = parsedBoxNumber === 0;
  const id = isReserve ? `item_${now}` : boxId(parsedBoxNumber);
  const existing = await getDoc(ref(id));
  if (existing.exists()) throw new Error("ALREADY_EXISTS");
  const nextStatus = isReserve
    ? status && status !== EQUIPMENT_STATUS.AVAILABLE && EDITABLE_STATUSES.has(status)
      ? status
      : EQUIPMENT_STATUS.RESERVE
    : EDITABLE_STATUSES.has(status)
      ? status
      : EQUIPMENT_STATUS.AVAILABLE;
  const imageData = imageFile ? await compressEquipmentImage(imageFile) : null;
  const body = {
    ...newBoxDoc(name.trim(), category.trim(), parsedBoxNumber, nextStatus, allowedDurationMinutes, deviceId, now, itemId, itemTagUid),
    ...(imageData ? { imageData } : {}),
  };
  const batch = writeBatch(db);
  batch.set(ref(id), body);
  batch.set(
    doc(collection(db, "adminActions")),
    auditRecord(
      "equipment_created",
      id,
      "Equipment created via the admin dashboard.",
      {},
      { name: body.name, category: body.category, boxNumber: body.boxNumber, status: body.status, itemId: body.itemId },
      now,
    ),
  );
  await batch.commit();
  return id;
}

export async function editBox(id, { name, category, boxNumber, imageFile, removeImage, status, allowedDurationMinutes, deviceId, itemId, itemTagUid }) {
  const parsedBoxNumber = Number(boxNumber);
  if (!Number.isInteger(parsedBoxNumber) || parsedBoxNumber < 0 || parsedBoxNumber > MAX_BOXES) {
    throw new Error("INVALID_BOX_NUMBER");
  }
  const equipmentRef = ref(id);
  const current = await getDoc(equipmentRef);
  if (!current.exists()) throw new Error("NOT_FOUND");
  const currentData = current.data();

  const imageData = imageFile ? await compressEquipmentImage(imageFile) : null;
  const now = Date.now();
  const updates = {
    name: name.trim(),
    category: category.trim(),
    boxNumber: Number(boxNumber),
    allowedDurationMinutes: Number(allowedDurationMinutes) || 0,
    deviceId: (deviceId || "").trim(),
    itemId: (itemId || "").trim(),
    itemTagUid: (itemTagUid || "").trim(),
    updatedAt: now,
  };
  // A borrowed box's status is owned by the borrow/return flow. Only allow
  // administrative status changes when the item is not currently on loan.
  if (currentData.status !== EQUIPMENT_STATUS.BORROWED && EDITABLE_STATUSES.has(status)) {
    updates.status =
      parsedBoxNumber === 0 && status === EQUIPMENT_STATUS.AVAILABLE ? EQUIPMENT_STATUS.RESERVE : status;
  }
  if (imageData) {
    updates.imageData = imageData;
    updates.imageUrl = deleteField();
    updates.imagePath = deleteField();
  } else if (removeImage) {
    updates.imageData = deleteField();
    updates.imageUrl = deleteField();
    updates.imagePath = deleteField();
  }

  const batch = writeBatch(db);
  batch.update(equipmentRef, updates);
  batch.set(
    doc(collection(db, "adminActions")),
    auditRecord(
      "equipment_updated",
      id,
      "Equipment updated via the admin dashboard.",
      {
        name: currentData.name || "",
        category: currentData.category || "",
        boxNumber: currentData.boxNumber || 0,
        status: currentData.status || "",
        allowedDurationMinutes: currentData.allowedDurationMinutes || 0,
        deviceId: currentData.deviceId || "",
        itemId: currentData.itemId || "",
      },
      {
        name: updates.name,
        category: updates.category,
        boxNumber: updates.boxNumber,
        status: updates.status || currentData.status || "",
        allowedDurationMinutes: updates.allowedDurationMinutes,
        deviceId: updates.deviceId,
        itemId: updates.itemId,
        imageChanged: Boolean(imageData || removeImage),
      },
      now,
    ),
  );
  await batch.commit();
}

/** Restrict several boxes at once after critical/high incidents. */
export async function restrictBoxes(equipmentIds, reason) {
  const ids = [...new Set(equipmentIds.filter(Boolean))];
  if (ids.length === 0) return 0;
  const normalizedReason = (reason || "Affected boxes restricted after security incidents.").trim();
  if (normalizedReason.length < 5) throw new Error("INVALID_AUDIT_REASON");
  const now = Date.now();
  const batch = writeBatch(db);
  ids.forEach((id) => {
    batch.update(ref(id), { status: EQUIPMENT_STATUS.MAINTENANCE, updatedAt: now });
  });
  batch.set(
    doc(collection(db, "adminActions")),
    auditRecord(
      "equipment_updated",
      "bulk",
      normalizedReason,
      { count: ids.length },
      { status: EQUIPMENT_STATUS.MAINTENANCE, source: "incident_bulk_restrict" },
      now,
    ),
  );
  await batch.commit();
  return ids.length;
}

/** Restrict or restore a box from an incident review. */
export async function setEquipmentStatus(equipmentId, status, reason) {
  if (!EDITABLE_STATUSES.has(status)) throw new Error("INVALID_EQUIPMENT_STATUS");
  const normalizedReason = (reason || "Status changed from incident review.").trim();
  if (normalizedReason.length < 5) throw new Error("INVALID_AUDIT_REASON");
  const equipmentRef = ref(equipmentId);
  const current = await getDoc(equipmentRef);
  if (!current.exists()) throw new Error("NOT_FOUND");
  const currentData = current.data();
  if (currentData.status === EQUIPMENT_STATUS.BORROWED) throw new Error("IS_BORROWED");

  const now = Date.now();
  const batch = writeBatch(db);
  batch.update(equipmentRef, { status, updatedAt: now });
  batch.set(
    doc(collection(db, "adminActions")),
    auditRecord(
      "equipment_updated",
      equipmentId,
      normalizedReason,
      { status: currentData.status || "" },
      { status, source: "incident_review" },
      now,
    ),
  );
  await batch.commit();
}

export async function deleteBox(equipment) {  if (equipment.status === STATUS_BORROWED) throw new Error("IS_BORROWED");
  const now = Date.now();
  const batch = writeBatch(db);
  batch.delete(ref(equipment.id));
  batch.set(
    doc(collection(db, "adminActions")),
    auditRecord(
      "equipment_deleted",
      equipment.id,
      "Equipment deleted via the admin dashboard.",
      {
        name: equipment.name || "",
        category: equipment.category || "",
        boxNumber: equipment.boxNumber || 0,
        status: equipment.status || "",
        deviceId: equipment.deviceId || "",
      },
      {},
      now,
    ),
  );
  await batch.commit();
}

/**
 * Administrator-initiated return (e.g. the item was found on the shelf).
 * Same three writes as the phone's return, in one transaction: clear the
 * loan, append a "return" row for the holder, drop a note in their inbox.
 */
export async function forceReturn(equipmentId, reason) {
  const normalizedReason = (reason || "").trim();
  if (normalizedReason.length < 5 || normalizedReason.length > 500) {
    throw new Error("INVALID_AUDIT_REASON");
  }

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref(equipmentId));
    if (!snap.exists()) throw new Error("NOT_FOUND");
    const current = { id: snap.id, ...snap.data() };
    if (current.status !== STATUS_BORROWED) throw new Error("NOT_BORROWED");

    const now = Date.now();
    tx.update(ref(equipmentId), returnUpdate());
    tx.set(
      doc(collection(db, "transactions")),
      transactionDoc(current, current.borrowedBy, current.borrowedByName, TXN_RETURN, now, {
        source: "web",
        sessionId: `admin_return_${current.id}_${now}`,
        deviceId: current.deviceId || "",
        note: `Manual return by administrator: ${normalizedReason}`,
      }),
    );
    tx.set(doc(collection(db, "adminActions")), {
      action: "manual_return",
      actorUid: auth.currentUser?.uid || "",
      actorEmail: auth.currentUser?.email || "",
      targetType: "equipment",
      targetId: current.id,
      reason: normalizedReason,
      previousState: {
        status: current.status,
        borrowerUid: current.borrowedBy,
        borrowedAt: current.borrowedAt,
        dueAt: current.dueAt,
      },
      resultingState: { status: STATUS_AVAILABLE, borrowerUid: "" },
      timestamp: now,
    });
    if (current.borrowedBy) {
      const n = eventNotification(current, current.borrowedBy, NOTIF_RETURN, now);
      tx.set(
        doc(db, "notifications", notificationId(current.borrowedBy, current.id, current.borrowedAt, NOTIF_RETURN)),
        { ...n, body: `Placed back in Box ${current.boxNumber} by an administrator.` },
      );
    }
    return current;
  });
}
