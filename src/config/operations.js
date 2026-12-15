// Operational thresholds and domain enums shared by the admin views.
// Business rules (loan length, grace period) stay in config/policy.js and
// appConfig/borrowingPolicy; these values only describe monitoring windows.

export const MAX_BOXES = 4;
export const DEVICE_OFFLINE_AFTER_MINUTES = 10;
export const SENSOR_STALE_AFTER_MINUTES = 15;

// Live MJPEG stream from the local Snek service. Override in .env when the
// monitoring laptop is reached through a LAN address or HTTPS tunnel.
export const SURVEILLANCE_LIVE_URL =
  import.meta.env.VITE_SURVEILLANCE_LIVE_URL || "http://127.0.0.1:5000/video";

export const EQUIPMENT_STATUS = Object.freeze({
  AVAILABLE: "available",
  BORROWED: "borrowed",
  RESERVE: "reserve",
  MAINTENANCE: "maintenance",
  MISSING: "missing",
  INACTIVE: "inactive",
});

export const EQUIPMENT_STATUS_OPTIONS = [
  { value: EQUIPMENT_STATUS.AVAILABLE, label: "Available" },
  { value: EQUIPMENT_STATUS.RESERVE, label: "Reserve" },
  { value: EQUIPMENT_STATUS.MAINTENANCE, label: "Maintenance" },
  { value: EQUIPMENT_STATUS.MISSING, label: "Missing" },
  { value: EQUIPMENT_STATUS.INACTIVE, label: "Inactive" },
];

export const EQUIPMENT_STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: EQUIPMENT_STATUS.AVAILABLE, label: "Available" },
  { value: EQUIPMENT_STATUS.BORROWED, label: "Borrowed" },
  { value: "due_soon", label: "Due soon" },
  { value: "overdue", label: "Overdue" },
  { value: EQUIPMENT_STATUS.RESERVE, label: "Reserve" },
  { value: EQUIPMENT_STATUS.MAINTENANCE, label: "Maintenance" },
  { value: EQUIPMENT_STATUS.MISSING, label: "Missing" },
  { value: EQUIPMENT_STATUS.INACTIVE, label: "Inactive" },
];

export const INCIDENT_STATUS = Object.freeze({
  NEW: "NEW",
  UNDER_REVIEW: "UNDER_REVIEW",
  ESCALATED: "ESCALATED",
  RESOLVED: "RESOLVED",
  DISMISSED: "DISMISSED",
});

export const INCIDENT_STATUS_OPTIONS = [
  { value: INCIDENT_STATUS.NEW, label: "New" },
  { value: INCIDENT_STATUS.UNDER_REVIEW, label: "Under review" },
  { value: INCIDENT_STATUS.ESCALATED, label: "Escalated" },
  { value: INCIDENT_STATUS.RESOLVED, label: "Resolved" },
  { value: INCIDENT_STATUS.DISMISSED, label: "Dismissed as false alarm" },
];

export const INCIDENT_SEVERITY = Object.freeze({
  CRITICAL: "CRITICAL",
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
  SYSTEM: "SYSTEM",
});

export const INCIDENT_SEVERITY_OPTIONS = [
  INCIDENT_SEVERITY.CRITICAL,
  INCIDENT_SEVERITY.HIGH,
  INCIDENT_SEVERITY.MEDIUM,
  INCIDENT_SEVERITY.LOW,
  INCIDENT_SEVERITY.SYSTEM,
];

export const CAMERA_EVENT_TYPES = Object.freeze({
  UNAUTHORIZED_CHANGE: "UNAUTHORIZED_CHANGE",
  RFID_DENIED: "RFID_DENIED",
  WRONG_BOX_RETURN: "WRONG_BOX_RETURN",
  MULTIPLE_ITEMS_REMOVED: "MULTIPLE_ITEMS_REMOVED",
  MULTIPLE_ITEMS_RETURNED: "MULTIPLE_ITEMS_RETURNED",
  WRONG_COMPARTMENT_RETURN: "WRONG_COMPARTMENT_RETURN",
  RFID_REPEATED_TAP: "RFID_REPEATED_TAP",
  LOST_RFID_SCANNED: "LOST_RFID_SCANNED",
});
