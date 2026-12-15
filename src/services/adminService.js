import { auth, db } from "../firebase";
import { collection, doc, getDocs, query, runTransaction, where } from "firebase/firestore";
import { normalizeRfidUid } from "../utils/validators";
import { STATUS_BORROWED } from "../utils/loan";

const userRef = (uid) => doc(db, "users", uid);
const cardRef = (uid) => doc(db, "rfidCards", uid);
const auditRef = () => doc(collection(db, "adminActions"));
const actor = () => ({ uid: auth.currentUser?.uid || "", email: auth.currentUser?.email || "" });

function auditRecord(action, targetType, targetId, reason, previousState, resultingState, now = Date.now()) {
  const admin = actor();
  return {
    action,
    actorUid: admin.uid,
    actorEmail: admin.email,
    targetType,
    targetId,
    reason: (reason || "").trim(),
    previousState,
    resultingState,
    timestamp: now,
  };
}

export async function setBorrowerStatus(uid, nextStatus, reason) {
  const normalizedReason = (reason || "").trim();
  if (normalizedReason.length < 5 || normalizedReason.length > 500) throw new Error("INVALID_AUDIT_REASON");
  const allowed = ["APPROVED_NO_RFID", "REJECTED", "SUSPENDED", "ACTIVE"];
  if (!allowed.includes(nextStatus)) throw new Error("INVALID_ACCOUNT_STATUS");

  await runTransaction(db, async (tx) => {
    const ref = userRef(uid);
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) throw new Error("NOT_FOUND");
    const user = snapshot.data();
    const previousStatus = user.accountStatus || "ACTIVE";
    const updates = {
      accountStatus: nextStatus,
      accountStatusReason: normalizedReason,
      accountStatusUpdatedAt: Date.now(),
    };
    // Reinstate: clear every automatic restriction and flag so both the app
    // and the tower treat the account as clean again. Only an administrator
    // can remove these restrictions.
    if (nextStatus !== "SUSPENDED") {
      updates.wrongBoxWarnings = 0;
      updates.blockedReason = "";
      updates.blockedAt = 0;
      updates.flagged = false;
      updates.flagReason = "";
      updates.flaggedAt = 0;
    }
    tx.update(ref, updates);
    tx.set(auditRef(), auditRecord("account_status", "user", uid, normalizedReason,
      { accountStatus: previousStatus }, { accountStatus: nextStatus }));
  });
}

export async function assignRfid(uid, rawUid, reason = "") {
  const cardUid = normalizeRfidUid(rawUid);
  if (!cardUid) throw new Error("INVALID_RFID");
  const normalizedReason = (reason || "RFID assignment/replacement").trim();
  const now = Date.now();
  const existingProfilesQuery = query(collection(db, "users"), where("rfidCardUid", "==", cardUid));
  const existingProfiles = await getDocs(existingProfilesQuery);
  const duplicateProfile = existingProfiles.docs.find((profileDoc) => profileDoc.id !== uid
    && profileDoc.data().rfidStatus !== "DISABLED"
    && profileDoc.data().rfidStatus !== "LOST");
  if (duplicateProfile) throw new Error("RFID_IN_USE");

  await runTransaction(db, async (tx) => {
    const profileRef = userRef(uid);
    const nextCardRef = cardRef(cardUid);
    const [profileSnapshot, nextCardSnapshot] = await Promise.all([
      tx.get(profileRef),
      tx.get(nextCardRef),
    ]);
    if (!profileSnapshot.exists()) throw new Error("NOT_FOUND");

    const profile = profileSnapshot.data();
    const accountStatus = profile.accountStatus || "ACTIVE";
    if (!["APPROVED_NO_RFID", "RFID_ASSIGNED", "ACTIVE", "RFID_DISABLED", "RFID_LOST", "SUSPENDED", "OVERDUE_RESTRICTED"].includes(accountStatus)) {
      throw new Error("ACCOUNT_NOT_APPROVED");
    }
    // A replacement card must never bypass an existing account restriction.
    const restrictedStatuses = ["SUSPENDED", "OVERDUE_RESTRICTED"];
    const nextAccountStatus = restrictedStatuses.includes(accountStatus) ? accountStatus : "ACTIVE";
    const existingCard = nextCardSnapshot.exists() ? nextCardSnapshot.data() : null;
    if (existingCard?.status === "ACTIVE" && existingCard.borrowerUid !== uid) {
      throw new Error("RFID_IN_USE");
    }
    const previousUid = normalizeRfidUid(profile.rfidCardUid || "");
    const previousCardRef = previousUid && previousUid !== cardUid ? cardRef(previousUid) : null;
    const previousCardSnapshot = previousCardRef ? await tx.get(previousCardRef) : null;

    if (previousCardSnapshot?.exists()) {
      tx.update(previousCardRef, {
        status: "REPLACED",
        replacedAt: now,
        replacedBy: cardUid,
      });
    }
    tx.set(nextCardRef, {
      uid: cardUid,
      borrowerUid: uid,
      status: "ACTIVE",
      assignedAt: existingCard?.assignedAt || now,
      updatedAt: now,
    });
    tx.update(profileRef, {
      rfidCardUid: cardUid,
      rfidStatus: "ACTIVE",
      accountStatus: nextAccountStatus,
      rfidAssignedAt: now,
    });
    tx.set(auditRef(), auditRecord(previousUid && previousUid !== cardUid ? "rfid_replaced" : "rfid_assigned",
      "user", uid, normalizedReason,
      { rfidCardUid: previousUid, rfidStatus: profile.rfidStatus || (previousUid ? "ACTIVE" : "NONE") },
      { rfidCardUid: cardUid, rfidStatus: "ACTIVE" }, now));
  });
}

export async function disableRfid(uid, reason, status = "DISABLED") {
  const normalizedReason = (reason || "").trim();
  if (normalizedReason.length < 5 || normalizedReason.length > 500) throw new Error("INVALID_AUDIT_REASON");
  if (!["DISABLED", "LOST"].includes(status)) throw new Error("INVALID_RFID_STATUS");
  const now = Date.now();

  await runTransaction(db, async (tx) => {
    const profileRef = userRef(uid);
    const profileSnapshot = await tx.get(profileRef);
    if (!profileSnapshot.exists()) throw new Error("NOT_FOUND");
    const profile = profileSnapshot.data();
    const cardUid = normalizeRfidUid(profile.rfidCardUid || "");
    const cardDocumentRef = cardUid ? cardRef(cardUid) : null;
    if (cardDocumentRef) await tx.get(cardDocumentRef);
    if (cardDocumentRef) {
      tx.set(cardDocumentRef, {
        uid: cardUid,
        borrowerUid: uid,
        status,
        disabledAt: now,
        updatedAt: now,
        reason: normalizedReason,
      }, { merge: true });
    }
    const profileUpdates = {
      rfidStatus: status,
      rfidStatusReason: normalizedReason,
      rfidStatusUpdatedAt: now,
      rfidCardUid: "",
    };
    // Never overwrite an existing account block/restriction when a card is
    // reported lost or disabled.
    if (!["SUSPENDED", "OVERDUE_RESTRICTED"].includes(profile.accountStatus)) {
      profileUpdates.accountStatus = status === "LOST" ? "RFID_LOST" : "RFID_DISABLED";
    }
    tx.update(profileRef, profileUpdates);
    tx.set(auditRef(), auditRecord(status === "LOST" ? "rfid_lost" : "rfid_disabled", "user", uid,
      normalizedReason,
      { rfidCardUid: cardUid, rfidStatus: profile.rfidStatus || "ACTIVE" },
      { rfidCardUid: "", rfidStatus: status }, now));
  });
}

export async function saveBorrowingPolicy(nextPolicy, reason) {
  const normalizedReason = (reason || "").trim();
  if (normalizedReason.length < 5 || normalizedReason.length > 500) throw new Error("INVALID_AUDIT_REASON");
  const policyRef = doc(db, "appConfig", "borrowingPolicy");
  const now = Date.now();
  await runTransaction(db, async (tx) => {
    const snapshot = await tx.get(policyRef);
    const previous = snapshot.exists() ? snapshot.data() : {};
    tx.set(policyRef, { ...nextPolicy, updatedAt: now, updatedBy: actor().uid });
    tx.set(auditRef(), auditRecord("borrowing_policy_updated", "appConfig", "borrowingPolicy",
      normalizedReason, previous, nextPolicy, now));
  });
}

export async function decideExtension(requestId, decision, reason) {
  const normalizedReason = (reason || "").trim();
  if (!(["APPROVED", "REJECTED"].includes(decision)) || normalizedReason.length < 5 || normalizedReason.length > 500) {
    throw new Error("INVALID_EXTENSION_DECISION");
  }
  const requestRef = doc(db, "extensionRequests", requestId);
  const now = Date.now();
  await runTransaction(db, async (tx) => {
    const snapshot = await tx.get(requestRef);
    if (!snapshot.exists()) throw new Error("NOT_FOUND");
    const request = snapshot.data();
    const currentStatus = (request.status || request.decision || "pending").toLowerCase();
    if (currentStatus !== "pending") throw new Error("EXTENSION_ALREADY_REVIEWED");
    const borrowerUid = request.uid || request.borrowerUid;
    let equipment;
    if (request.equipmentId) {
      const equipmentSnapshot = await tx.get(doc(db, "equipment", request.equipmentId));
      if (!equipmentSnapshot.exists()) throw new Error("EXTENSION_LOAN_NOT_ACTIVE");
      equipment = { id: equipmentSnapshot.id, ...equipmentSnapshot.data() };
    } else {
      const activeLoans = await tx.get(query(
        collection(db, "equipment"),
        where("borrowedBy", "==", borrowerUid),
        where("status", "==", STATUS_BORROWED),
      ));
      if (activeLoans.size !== 1) throw new Error("EXTENSION_LOAN_NOT_ACTIVE");
      equipment = { id: activeLoans.docs[0].id, ...activeLoans.docs[0].data() };
    }
    if (equipment.status !== STATUS_BORROWED || equipment.borrowedBy !== borrowerUid) {
      throw new Error("EXTENSION_LOAN_NOT_ACTIVE");
    }
    if (request.currentDueAt && Number(request.currentDueAt) !== Number(equipment.dueAt)) {
      throw new Error("EXTENSION_LOAN_CHANGED");
    }
    const admin = actor();
    tx.update(requestRef, {
      status: decision.toLowerCase(),
      decisionReason: normalizedReason,
      reviewedBy: admin.uid,
      reviewedByEmail: admin.email,
      reviewedAt: now,
    });
    tx.set(auditRef(), auditRecord("extension_decision", "extensionRequest", requestId, normalizedReason,
      { status: "pending", dueAt: equipment.dueAt }, { status: decision.toLowerCase() }, now));
  });
}
/** Admin resolves a borrower lost-RFID report (audit-logged). */
export async function resolveLostReport(report, status, resolution = "") {
  if (!report?.id) throw new Error("INVALID_REPORT");
  const admin = actor();
  const now = Date.now();
  await runTransaction(db, async (tx) => {
    const ref = doc(db, "rfidLossReports", report.id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("REPORT_NOT_FOUND");
    tx.update(ref, {
      status,
      resolution: (resolution || "").slice(0, 500),
      reviewedBy: admin.uid,
      reviewedByEmail: admin.email,
      reviewedAt: now,
    });
    tx.set(auditRef(), auditRecord("report_review", "rfidLossReport", report.id,
      resolution || `Lost RFID report marked ${status}`, { status: snap.data()?.status || "PENDING" }, { status }, now));
  });
}
