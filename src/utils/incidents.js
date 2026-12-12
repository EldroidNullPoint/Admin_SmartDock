import { CAMERA_EVENT_TYPES } from "../config/operations";

export const INCIDENT_KIND = Object.freeze({
  TRANSACTION: "transaction",
  CAMERA: "camera",
});

export const CAMERA_EVENT_LABELS = {
  [CAMERA_EVENT_TYPES.UNAUTHORIZED_CHANGE]: "Unauthorized box change",
  [CAMERA_EVENT_TYPES.RFID_DENIED]: "RFID access denied",
  [CAMERA_EVENT_TYPES.WRONG_BOX_RETURN]: "Item returned to wrong box",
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
};

export function deriveIncidentCode(incident) {
  const note = `${incident.note || ""} ${incident.eventLabel || ""}`.toLowerCase();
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
