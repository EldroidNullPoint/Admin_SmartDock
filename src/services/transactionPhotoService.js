import { collection, doc, getDoc, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase";

/** Loads the camera photo linked to a transaction event id. */
export async function getTransactionPhoto(transactionId) {
  if (!transactionId) return null;
  const snapshot = await getDoc(doc(db, "transactionPhotos", transactionId));
  if (!snapshot.exists()) return null;
  return snapshot.data();
}

/** Records that an administrator opened a transaction photo. */
export async function auditTransactionPhotoView(transaction) {
  if (!transaction?.id) return;
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "adminActions")), {
    action: "transaction_photo_viewed",
    actorUid: auth.currentUser?.uid || "",
    actorEmail: auth.currentUser?.email || "",
    targetType: "transaction",
    targetId: transaction.id,
    reason: `Transaction photo opened for ${transaction.type || "transaction"} in Box ${transaction.boxNumber || "?"}.`,
    previousState: {},
    resultingState: {
      transactionId: transaction.id,
      uid: transaction.uid || "",
      boxNumber: transaction.boxNumber || 0,
    },
    timestamp: Date.now(),
  });
  await batch.commit();
}
