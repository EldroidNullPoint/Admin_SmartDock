import { CAMERA_EVENT_TYPES } from "../config/operations";

export const INCIDENT_KIND = Object.freeze({
  TRANSACTION: "transaction",
  CAMERA: "camera",
});

export const CAMERA_EVENT_LABELS = {
  [CAMERA_EVENT_TYPES.UNAUTHORIZED_CHANGE]: "Unauthorized box change",
  [CAMERA_EVENT_TYPES.RFID_DENIED]: "RFID access denied",
  [CAMERA_EVENT_TYPES.WRONG_BOX_RETURN]: "Item returned to wrong box",
  [CAMERA_EVENT_TYPES.MULTIPLE_ITEMS_REMOVED]: "Multiple items removed during borrowing",
  [CAMERA_EVENT_TYPES.MULTIPLE_ITEMS_RETURNED]: "Multiple items detected during return",
  [CAMERA_EVENT_TYPES.WRONG_COMPARTMENT_RETURN]: "Item returned to wrong compartment",
  [CAMERA_EVENT_TYPES.RFID_REPEATED_TAP]: "Repeated RFID tap during transaction",
  RFID_UNAUTHORIZED: "Unauthorized RFID card",
  LOST_RFID_SCANNED: "Lost / disabled RFID card scanned",
};

/** Stable codes from doc 06 §2 (plus a generic RFID fallback). */
export const INCIDENT_CODE_LABELS = {
  UNREGISTERED_RFID: "Unregistered RFID Card",
  DISABLED_RFID: "Disabled RFID Card",
  INACTIVE_ACCOUNT: "Inactive Borrower Account",
  BLOCKED_OR_FLAGGED_ACCOUNT: "Blocked or Flagged Account",
  RFID_LOOKUP_FAILED: "RFID Verification Failed",
  INVALID_RFID_ATTEMPT: "Invalid RFID Attempt",
  REPEATED_INVALID_RFID: "Repeated Invalid RFID Attempts",
  SENSOR_FAULT: "Sensor Fault",
  NO_ACTIVE_AUTHORIZATION: "Action Without RFID Authorization",
  UNAUTHORIZED_REMOVAL: "Unauthorized Item Removal",
  UNAUTHORIZED_PLACEMENT: "Unauthorized Item Placement",
  ITEM_MISMATCH: "Item Identity Mismatch",
  UNAUTHORIZED_BOX_CHANGE: "Unauthorized Box Status Change",
  WRONG_BOX_REMOVAL: "Item Removed From Wrong Box",
  WRONG_BOX_RETURN: "Item Returned To Wrong Box",
  ITEM_SWITCHING: "Item Switching Between Boxes",
  DUPLICATE_TRANSACTION: "Duplicate Transaction Attempt",
  CAMERA_CAPTURE_FAILED: "Incident Snapshot Failed",
  // Transaction integrity / violation incident types.
  MULTIPLE_ITEMS_REMOVED: "Multiple Items Removed During Borrowing",
  MULTIPLE_ITEMS_RETURNED: "Multiple Items Detected During Return",
  WRONG_COMPARTMENT_RETURN: "Wrong Compartment Return",
  BORROWING_TIMEOUT: "Borrowing Period Exceeded",
  UNAUTHORIZED_ITEM_REMOVAL: "Unauthorized Item Removal",
  RFID_REPEATED_TAP: "Repeated RFID Tap",
  TRANSACTION_TIMEOUT: "Transaction Timeout",
  RFID_UNAUTHORIZED: "Unauthorized RFID Card",
  BORROW_LIMIT_REACHED: "Borrow Limit Reached (Attempted Second Item)",
  RETURN_WITHOUT_BORROW: "Return Without Borrowing Record",
  RETURN_NOT_ALLOWED: "Return Not Allowed (Item Not Borrowed By User)",
  LOST_RFID_SCANNED: "Lost / Disabled RFID Card Scanned",
};

const SEVERITY_BY_CODE = {
  UNAUTHORIZED_REMOVAL: "HIGH",
  UNAUTHORIZED_PLACEMENT: "HIGH",
  ITEM_MISMATCH: "HIGH",
  ITEM_SWITCHING: "CRITICAL",
  WRONG_BOX_REMOVAL: "HIGH",
  WRONG_BOX_RETURN: "HIGH",
  NO_ACTIVE_AUTHORIZATION: "MEDIUM",
  UNAUTHORIZED_BOX_CHANGE: "MEDIUM",
  UNREGISTERED_RFID: "LOW",
  DISABLED_RFID: "LOW",
  INACTIVE_ACCOUNT: "LOW",
  BLOCKED_OR_FLAGGED_ACCOUNT: "MEDIUM",
  RFID_LOOKUP_FAILED: "LOW",
  INVALID_RFID_ATTEMPT: "LOW",
  REPEATED_INVALID_RFID: "HIGH",
  SENSOR_FAULT: "SYSTEM",
  DUPLICATE_TRANSACTION: "MEDIUM",
  CAMERA_CAPTURE_FAILED: "SYSTEM",
  MULTIPLE_ITEMS_REMOVED: "HIGH",
  MULTIPLE_ITEMS_RETURNED: "MEDIUM",
  WRONG_COMPARTMENT_RETURN: "HIGH",
  BORROWING_TIMEOUT: "MEDIUM",
  UNAUTHORIZED_ITEM_REMOVAL: "HIGH",
  RFID_REPEATED_TAP: "LOW",
  TRANSACTION_TIMEOUT: "LOW",
  RFID_UNAUTHORIZED: "LOW",
  BORROW_LIMIT_REACHED: "LOW",
  RETURN_WITHOUT_BORROW: "MEDIUM",
  RETURN_NOT_ALLOWED: "HIGH",
  LOST_RFID_SCANNED: "HIGH",
};

export function deriveIncidentCode(incident) {
  // Explicit code emitted by the tower / worker / camera service wins.
  if (incident.incidentCode && INCIDENT_CODE_LABELS[incident.incidentCode]) {
    return incident.incidentCode;
  }
  const note = `${incident.note || ""} ${incident.eventLabel || ""}`.toLowerCase();
  for (const code of [
    "MULTIPLE_ITEMS_REMOVED", "MULTIPLE_ITEMS_RETURNED", "WRONG_COMPARTMENT_RETURN",
    "BORROWING_TIMEOUT", "UNAUTHORIZED_ITEM_REMOVAL", "RFID_REPEATED_TAP",
    "TRANSACTION_TIMEOUT", "RFID_UNAUTHORIZED",
  ]) {
    if (note.includes(code.toLowerCase())) return code;
  }
  if (note.includes("multiple items") && note.includes("removed")) return "MULTIPLE_ITEMS_REMOVED";
  if (note.includes("multiple items") && (note.includes("return") || note.includes("placed"))) return "MULTIPLE_ITEMS_RETURNED";
  if (note.includes("wrong compartment")) return "WRONG_COMPARTMENT_RETURN";
  if (note.includes("borrowing period") || note.includes("exceeded the allowed borrowing")) return "BORROWING_TIMEOUT";
  const expectedBox = Number(incident.expectedBoxNumber) || 0;
  const actualBox = Number(incident.actualBoxNumber) || 0;
  const wrongBox = expectedBox > 0 && actualBox > 0 && expectedBox !== actualBox;
  if (incident.expectedItemId && incident.itemId && incident.expectedItemId !== incident.itemId) {
    return "ITEM_MISMATCH";
  }
  if (incident.kind === "transaction") {
    if (wrongBox && note.includes("removed")) return "WRONG_BOX_REMOVAL";
    if (wrongBox && note.includes("placed")) return "WRONG_BOX_RETURN";
    if (note.includes("removed")) return "UNAUTHORIZED_REMOVAL";
    if (note.includes("placed")) return "UNAUTHORIZED_PLACEMENT";
    return "NO_ACTIVE_AUTHORIZATION";
  }
  if (incident.eventType === CAMERA_EVENT_TYPES.MULTIPLE_ITEMS_REMOVED) return "MULTIPLE_ITEMS_REMOVED";
  if (incident.eventType === CAMERA_EVENT_TYPES.MULTIPLE_ITEMS_RETURNED) return "MULTIPLE_ITEMS_RETURNED";
  if (incident.eventType === CAMERA_EVENT_TYPES.WRONG_COMPARTMENT_RETURN) return "WRONG_COMPARTMENT_RETURN";
  if (incident.eventType === CAMERA_EVENT_TYPES.RFID_REPEATED_TAP) return "RFID_REPEATED_TAP";
  if (incident.eventType === CAMERA_EVENT_TYPES.RFID_DENIED) {
    if (note.includes("unregistered")) return "UNREGISTERED_RFID";
    if (note.includes("disabled")) return "DISABLED_RFID";
    if (note.includes("flagged") || note.includes("blocked")) return "BLOCKED_OR_FLAGGED_ACCOUNT";
    if (note.includes("inactive") || note.includes("account")) return "INACTIVE_ACCOUNT";
    if (note.includes("read") || note.includes("lookup")) return "RFID_LOOKUP_FAILED";
    return "INVALID_RFID_ATTEMPT";
  }
  if (wrongBox && note.includes("removed")) return "WRONG_BOX_REMOVAL";
  if (wrongBox && note.includes("placed")) return "WRONG_BOX_RETURN";
  if (note.includes("removed")) return "UNAUTHORIZED_REMOVAL";
  if (note.includes("placed")) return "UNAUTHORIZED_PLACEMENT";
  return "UNAUTHORIZED_BOX_CHANGE";
}

export const severityForCode = (code) => SEVERITY_BY_CODE[code] || "MEDIUM";

export const incidentCodeLabel = (code) => INCIDENT_CODE_LABELS[code] || code || "Incident";

/** Stable review-document id. Reviews never mutate the append-only source. */
export const incidentKey = (kind, id) => `${kind}_${id}`;

export function incidentOccurredAt(incident) {
  return incident.eventTime || incident.timestamp || incident.syncedAt || 0;
}
