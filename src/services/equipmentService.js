// Every equipment write the dashboard performs. Shapes mirror
// SmartDockRepository.kt / LoanPolicy.kt so the borrower app and the
// security rules accept them.
import {
  collection,
  deleteField,
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import {
  NOTIF_RETURN,
  TXN_RETURN,
  eventNotification,
  notificationId,
  returnUpdate,
  transactionDoc,
} from "../utils/loan";
import { boxId } from "../utils/validators";
import { SEED_EQUIPMENT, newBoxDoc } from "../utils/seedEquipment";
import { compressEquipmentImage } from "../utils/equipmentImageUpload";

const ref = (id) => doc(db, "equipment", id);

export async function addBox({ name, category, boxNumber, imageFile }) {
  const id = boxId(boxNumber);
  const existing = await getDoc(ref(id));
  if (existing.exists()) throw new Error("ALREADY_EXISTS");
  const imageData = imageFile ? await compressEquipmentImage(imageFile) : null;
  await setDoc(ref(id), {
    ...newBoxDoc(name.trim(), category, boxNumber),
    ...(imageData ? { imageData } : {}),
  });
  return id;
}

export async function editBox(id, { name, category, boxNumber, imageFile, removeImage }) {
  const equipmentRef = ref(id);
  const current = await getDoc(equipmentRef);
  if (!current.exists()) throw new Error("NOT_FOUND");

  const imageData = imageFile ? await compressEquipmentImage(imageFile) : null;
  const updates = {
    name: name.trim(),
    category,
    boxNumber: Number(boxNumber),
  };
  if (imageData) {
    updates.imageData = imageData;
    updates.imageUrl = deleteField();
    updates.imagePath = deleteField();
  } else if (removeImage) {
    updates.imageData = deleteField();
    updates.imageUrl = deleteField();
    updates.imagePath = deleteField();
  }

  await updateDoc(equipmentRef, updates);
}

export async function deleteBox(equipment) {
  if (equipment.status === "borrowed") throw new Error("IS_BORROWED");
  await deleteDoc(ref(equipment.id));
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
    if (current.status !== "borrowed") throw new Error("NOT_BORROWED");

    const now = Date.now();
    tx.update(ref(equipmentId), returnUpdate());
    tx.set(
      doc(collection(db, "transactions")),
      transactionDoc(current, current.borrowedBy, current.borrowedByName, TXN_RETURN, now),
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
      resultingState: { status: "available", borrowerUid: "" },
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

/** Creates the 10 sample boxes (same as "Add sample equipment" on the phone). */
export async function seedEquipment() {
  const batch = writeBatch(db);
  SEED_EQUIPMENT.forEach(({ id, ...data }) => batch.set(ref(id), data));
  await batch.commit();
}
