import { collection, doc, runTransaction, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase";
import { INCIDENT_STATUS, INCIDENT_STATUS_OPTIONS } from "../config/operations";
import { INCIDENT_KIND, incidentKey, severityForCode } from "../utils/incidents";

const ALLOWED = new Set(INCIDENT_STATUS_OPTIONS.map((option) => option.value));
const BATCH_LIMIT = 400;

function actor() {
  return {
    uid: auth.currentUser?.uid || "",
    email: auth.currentUser?.email || "",
  };
}

function reviewRef(key) {
  return doc(db, "incidentReviews", key);
}

/**
 * Records an administrator review without touching the append-only incident
 * source (transactions or cameraEvents). Reviews live in incidentReviews/{key}.
 */
export async function saveIncidentReview({ incident, status, note, assignToMe = false }) {
  if (!incident?.key) throw new Error("INVALID_INCIDENT");
  if (!ALLOWED.has(status)) throw new Error("INVALID_INCIDENT_STATUS");
  const trimmedNote = (note || "").trim();
  if (trimmedNote.length > 1000) throw new Error("INVALID_INCIDENT_NOTE");
  if (status === INCIDENT_STATUS.DISMISSED && trimmedNote.length < 5) {
    throw new Error("INCIDENT_REASON_REQUIRED");
  }

  const reviewRef = doc(db, "incidentReviews", incident.key);
  const auditRef = doc(collection(db, "adminActions"));
  const now = Date.now();
  const admin = actor();

  await runTransaction(db, async (tx) => {
    const existing = await tx.get(reviewRef);
    const previous = existing.exists() ? existing.data() : {};
    const previousStatus = previous.status || "NEW";
    const assignedUid = assignToMe ? admin.uid : previous.assignedAdminUid || "";
    const assignedEmail = assignToMe ? admin.email : previous.assignedAdminEmail || "";
    tx.set(reviewRef, {
      incidentKind: incident.kind,
      sourceId: incident.sourceId,
      correlationId: incident.correlationId || "",
      code: incident.code || previous.code || "",
      severity: severityForCode(incident.code || previous.code),
      itemId: incident.itemId || previous.itemId || "",
      itemTagUid: incident.itemTagUid || previous.itemTagUid || "",
      expectedItemId: incident.expectedItemId || previous.expectedItemId || "",
      transactionId: incident.transactionId || previous.transactionId || "",
      expectedBoxId: incident.expectedBoxNumber || previous.expectedBoxId || 0,
      actualBoxId: incident.actualBoxNumber || previous.actualBoxId || 0,
      rfidUidMasked: incident.rfidUidMasked || previous.rfidUidMasked || "",
      status,
      note: trimmedNote,
      resolution: status === INCIDENT_STATUS.RESOLVED
        ? (trimmedNote || previous.resolution || "Resolved")
        : previous.resolution || "",
      resolutionBy: status === INCIDENT_STATUS.RESOLVED ? admin.email : previous.resolutionBy || "",
      resolvedAt: status === INCIDENT_STATUS.RESOLVED ? now : previous.resolvedAt || 0,
      assignedAdminUid: assignedUid,
      assignedAdminEmail: assignedEmail,
      archived: previous.archived === true,
      reviewedBy: admin.uid,
      reviewedByEmail: admin.email,
      reviewedAt: now,
    });
    tx.set(auditRef, {
      action: "incident_review",
      actorUid: admin.uid,
      actorEmail: admin.email,
      targetType: "incident",
      targetId: incident.key,
      reason: trimmedNote || `Incident marked ${status.replaceAll("_", " ")}`,
      previousState: { status: previousStatus, assignedAdminUid: previous.assignedAdminUid || "" },
      resultingState: { status, assignedAdminUid: assignedUid },
      timestamp: now,
    });
  });
}

/** Keys to archive for an incident, including its linked camera evidence. */
function keysForIncident(incident) {
  const keys = new Set([incident.key]);
  if (incident.kind === INCIDENT_KIND.TRANSACTION && incident.cameraEventId) {
    keys.add(incidentKey(INCIDENT_KIND.CAMERA, incident.cameraEventId));
  }
  return [...keys];
}

function archivePayload(incident, archived, note, now, admin) {
  const review = incident.review || {};
  const code = incident.code || review.code || "";
  return {
    incidentKind: incident.kind,
    sourceId: incident.sourceId,
    correlationId: incident.correlationId || "",
    code,
    severity: severityForCode(code),
    itemId: incident.itemId || review.itemId || "",
    itemTagUid: incident.itemTagUid || review.itemTagUid || "",
    expectedItemId: incident.expectedItemId || review.expectedItemId || "",
    transactionId: incident.transactionId || review.transactionId || "",
    expectedBoxId: incident.expectedBoxNumber || review.expectedBoxId || 0,
    actualBoxId: incident.actualBoxNumber || review.actualBoxId || 0,
    rfidUidMasked: incident.rfidUidMasked || review.rfidUidMasked || "",
    status: archived ? INCIDENT_STATUS.DISMISSED : INCIDENT_STATUS.UNDER_REVIEW,
    note,
    resolution: review.resolution || "",
    assignedAdminUid: review.assignedAdminUid || "",
    assignedAdminEmail: review.assignedAdminEmail || "",
    archived,
    archivedAt: archived ? now : 0,
    archivedBy: archived ? admin.uid : "",
    reviewedBy: admin.uid,
    reviewedByEmail: admin.email,
    reviewedAt: now,
  };
}

/**
 * Archives or restores one incident. The source event and its evidence are
 * never deleted; the review record hides it from the active list.
 */
export async function archiveIncident(incident, archived = true) {
  if (!incident?.key) throw new Error("INVALID_INCIDENT");
  const now = Date.now();
  const admin = actor();
  const note = archived
    ? (incident.review?.note || "Archived from the admin console.")
    : (incident.review?.note || "Restored from the archive.");

  const batch = writeBatch(db);
  keysForIncident(incident).forEach((key) => {
    batch.set(reviewRef(key), archivePayload(incident, archived, note, now, admin), { merge: true });
  });
  batch.set(doc(collection(db, "adminActions")), {
    action: "incident_review",
    actorUid: admin.uid,
    actorEmail: admin.email,
    targetType: "incident",
    targetId: incident.key,
    reason: archived ? "Incident archived from the active list." : "Incident restored to the active list.",
    previousState: { archived: !archived },
    resultingState: { archived },
    timestamp: now,
  });
  await batch.commit();
}

/**
 * Archives or restores every supplied incident in batches. Linked camera
 * evidence is included so a merged incident does not reappear on its own.
 */
export async function archiveAllIncidents(incidents, archived = true) {
  const unique = new Map();
  incidents.forEach((incident) => {
    keysForIncident(incident).forEach((key) => {
      if (!unique.has(key)) unique.set(key, incident);
    });
  });

  const now = Date.now();
  const admin = actor();
  const entries = [...unique.entries()];
  let written = 0;

  for (let start = 0; start < entries.length; start += BATCH_LIMIT) {
    const batch = writeBatch(db);
    entries.slice(start, start + BATCH_LIMIT).forEach(([key, incident]) => {
      const note = archived
        ? (incident.review?.note || "Archived by a bulk flush.")
        : (incident.review?.note || "Restored by a bulk action.");
      batch.set(reviewRef(key), archivePayload(incident, archived, note, now, admin), { merge: true });
      written += 1;
    });
    await batch.commit();
  }

  if (written > 0) {
    const batch = writeBatch(db);
    batch.set(doc(collection(db, "adminActions")), {
      action: "incident_review",
      actorUid: admin.uid,
      actorEmail: admin.email,
      targetType: "incidents",
      targetId: "bulk",
      reason: archived
        ? `Flushed ${written} incident${written === 1 ? "" : "s"} from the active list.`
        : `Restored ${written} incident${written === 1 ? "" : "s"} from the archive.`,
      previousState: { archived: !archived, count: written },
      resultingState: { archived, count: written },
      timestamp: now,
    });
    await batch.commit();
  }

  return written;
}

