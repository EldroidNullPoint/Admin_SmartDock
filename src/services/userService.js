// Borrower-profile writes. Always updateDoc (merge) so the `uid` field the
// borrower rule checks is never removed. Never touch uid/email/provider/createdAt.
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { normalizeRfidUid } from "../utils/validators";

const ref = (uid) => doc(db, "users", uid);

export async function updateProfile(uid, { firstName, lastName, rfidCardUid, notificationsEnabled }) {
  await updateDoc(ref(uid), {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    rfidCardUid: normalizeRfidUid(rfidCardUid),
    notificationsEnabled: Boolean(notificationsEnabled),
  });
}

export async function flagBorrower(uid, reason) {
  await updateDoc(ref(uid), {
    flagged: true,
    flagReason: (reason || "").trim(),
    flaggedAt: Date.now(),
  });
}

export async function unflagBorrower(uid) {
  await updateDoc(ref(uid), { flagged: false, flagReason: "", flaggedAt: 0 });
}
