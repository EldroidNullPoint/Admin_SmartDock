// Schema defaults for appConfig/borrowingPolicy. The Firestore document is the
// single source of truth at runtime; these values only describe the shape of a
// policy that has never been configured, so the admin form has valid inputs.
// Do not duplicate loan durations or grace periods in components.
export const POLICY_SCHEMA_DEFAULTS = Object.freeze({
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  allowedDays: [1, 2, 3, 4, 5],
  openTime: "08:00",
  borrowingCutoff: "16:30",
  returnCutoff: "17:00",
  holidays: [],
  specialHours: [],
  defaultMaxDurationMinutes: 90,
  minimumBorrowMinutes: 30,
  maxActiveLoansPerBorrower: 1,
  overdueGraceMinutes: 60,
  borrowingEnabled: true,
  returnsEnabled: true,
  extensionsEnabled: true,
  allowedExtensionMinutes: [30, 60],
  maxExtensionsPerLoan: 1,
  latestExtensionRequestMinutesBeforeDue: 30,
  allowOverdueExtensionRequests: false,
});

/** Display-only thresholds (not loan rules). */
export const DUE_SOON_WINDOW_MINUTES = 60;
export const ALERT_BADGE_WINDOW_HOURS = 24;
