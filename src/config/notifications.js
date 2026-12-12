export const NOTIFICATION_SETTINGS_DEFAULTS = Object.freeze({
  criticalIncidents: true,
  highIncidents: true,
  captureFailed: true,
  overdueLoans: true,
  deviceOffline: true,
  cameraOffline: true,
  dailyDigest: false,
});

export const NOTIFICATION_SETTING_FIELDS = [
  ["criticalIncidents", "Critical incidents"],
  ["highIncidents", "High-severity incidents"],
  ["captureFailed", "Camera capture failures"],
  ["overdueLoans", "Overdue loans"],
  ["deviceOffline", "ESP32 device offline"],
  ["cameraOffline", "Camera service offline"],
  ["dailyDigest", "Daily security digest"],
];
