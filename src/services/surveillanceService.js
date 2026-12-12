import { collection, doc, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase";

/** Records that an administrator opened/exported surveillance evidence. */
export async function auditSurveillanceView(segment) {
  if (!segment?.segmentId) return;
  const now = Date.now();
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "adminActions")), {
    action: "surveillance_viewed",
    actorUid: auth.currentUser?.uid || "",
    actorEmail: auth.currentUser?.email || "",
    targetType: "surveillanceSegment",
    targetId: segment.segmentId,
    reason: `Playback opened for ${segment.date || "surveillance"} segment.`,
    previousState: {},
    resultingState: { segmentId: segment.segmentId, date: segment.date || "" },
    timestamp: now,
  });
  await batch.commit();
}
