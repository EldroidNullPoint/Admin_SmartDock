import { collection, doc, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase";

/** Records that an administrator opened/exported surveillance evidence. */
export async function auditSurveillanceView(segment) {
  if (!segment?.segmentId) return;
  await writeAudit("surveillance_viewed", `Playback opened for ${segment.date || "surveillance"} segment.`, segment);
}

/** Records that an administrator downloaded an hourly surveillance file. */
export async function auditSurveillanceDownload(segment) {
  if (!segment?.segmentId) return;
  await writeAudit("surveillance_downloaded", `Hourly video downloaded for ${segment.date || "surveillance"}.`, segment);
}

async function writeAudit(action, reason, segment) {
  const now = Date.now();
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "adminActions")), {
    action,
    actorUid: auth.currentUser?.uid || "",
    actorEmail: auth.currentUser?.email || "",
    targetType: "surveillanceSegment",
    targetId: segment.segmentId,
    reason,
    previousState: {},
    resultingState: { segmentId: segment.segmentId, date: segment.date || "", hour: segment.hourStart || 0 },
    timestamp: now,
  });
  await batch.commit();
}
