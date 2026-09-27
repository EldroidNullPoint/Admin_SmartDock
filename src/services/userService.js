// Borrower-profile writes. Always updateDoc (merge) so the `uid` field the
// borrower rule checks is never removed. Never touch uid/email/provider/createdAt.
import { collection, doc, runTransaction, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase";

const ref = (uid) => doc(db, "users", uid);

export async function updateProfile(uid, { firstName, lastName, notificationsEnabled }) {
  await updateDoc(ref(uid), {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    notificationsEnabled: Boolean(notificationsEnabled),
  });
}

export async function flagBorrower(uid, reason) {
  const normalizedReason = (reason || "").trim();
  if (normalizedReason.length < 5 || normalizedReason.length > 500) throw new Error("INVALID_AUDIT_REASON");
  await runTransaction(db, async (tx) => {
    const profileRef = ref(uid);
    const snapshot = await tx.get(profileRef);
    if (!snapshot.exists()) throw new Error("NOT_FOUND");
    const now = Date.now();
    tx.update(profileRef, { flagged: true, flagReason: normalizedReason, flaggedAt: now });
    tx.set(doc(collection(db, "adminActions")), {
      action: "borrower_flagged",
      actorUid: auth.currentUser?.uid || "",
      actorEmail: auth.currentUser?.email || "",
      targetType: "user",
      targetId: uid,
      reason: normalizedReason,
      previousState: { flagged: snapshot.data().flagged === true },
      resultingState: { flagged: true },
      timestamp: now,
    });
  });
}

export async function unflagBorrower(uid, reason) {
  const normalizedReason = (reason || "").trim();
  if (normalizedReason.length < 5 || normalizedReason.length > 500) throw new Error("INVALID_AUDIT_REASON");
  await runTransaction(db, async (tx) => {
    const profileRef = ref(uid);
    const snapshot = await tx.get(profileRef);
    if (!snapshot.exists()) throw new Error("NOT_FOUND");
    const now = Date.now();
    tx.update(profileRef, { flagged: false, flagReason: "", flaggedAt: 0 });
    tx.set(doc(collection(db, "adminActions")), {
      action: "borrower_unflagged",
      actorUid: auth.currentUser?.uid || "",
      actorEmail: auth.currentUser?.email || "",
      targetType: "user",
      targetId: uid,
      reason: normalizedReason,
      previousState: { flagged: snapshot.data().flagged === true },
      resultingState: { flagged: false },
      timestamp: now,
    });
  });
}
