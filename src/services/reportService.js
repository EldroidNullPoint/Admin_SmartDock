import { collection, doc, runTransaction } from "firebase/firestore";
import { auth, db } from "../firebase";

export const REPORT_CATEGORIES = Object.freeze({
  SNATCHED_ITEM: "Another person took an item during the transaction",
  WRONG_ATTRIBUTION: "Transaction/violation recorded under wrong account",
  UNAUTHORIZED_RFID_USE: "RFID card/account used by someone else",
  WRONG_ITEM_IN_BOX: "Wrong or damaged item in the box",
  BOX_HARDWARE_ISSUE: "Box / sensor / LED / door hardware issue",
  OTHER: "Other",
});

export const REPORT_STATUS_OPTIONS = [
  { value: "NEW", label: "New" },
  { value: "UNDER_REVIEW", label: "Under review" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "DISMISSED", label: "Dismissed" },
];

export const reportCategoryLabel = (code) => REPORT_CATEGORIES[code] || code || "Report";

/** Admin review of a borrower report + audit entry. */
export async function saveReportReview({ report, status, adminNotes, resolution }) {
  if (!report?.id) throw new Error("INVALID_REPORT");
  if (!REPORT_STATUS_OPTIONS.some((s) => s.value === status)) throw new Error("INVALID_REPORT_STATUS");
  const notes = (adminNotes || "").trim();
  const res = (resolution || "").trim();
  if (notes.length > 1000 || res.length > 1000) throw new Error("REPORT_NOTE_TOO_LONG");
  const admin = {
    uid: auth.currentUser?.uid || "",
    email: auth.currentUser?.email || "",
  };
  const now = Date.now();
  const reportRef = doc(db, "userReports", report.id);
  const auditRef = doc(collection(db, "adminActions"));
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(reportRef);
    if (!snap.exists()) throw new Error("REPORT_NOT_FOUND");
    const prev = snap.data() || {};
    tx.update(reportRef, {
      status,
      adminNotes: notes,
      resolution: res,
      reviewedBy: admin.uid,
      reviewedByEmail: admin.email,
      reviewedAt: now,
    });
    tx.set(auditRef, {
      action: "report_review",
      actorUid: admin.uid,
      actorEmail: admin.email,
      targetType: "userReport",
      targetId: report.id,
      reason: notes || res || `Report marked ${status}`,
      previousState: { status: prev.status || "NEW" },
      resultingState: { status },
      timestamp: now,
    });
  });
}
