export const MAINTENANCE_DEFAULT_MESSAGE =
  "SmartDock is under maintenance. Please try again shortly.";

/** Builds the default borrower-facing announcement for a scheduled window. */
export function defaultMaintenanceAnnouncement(startAt, endAt) {
  const day = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  const start = new Date(startAt);
  if (endAt) {
    const end = new Date(endAt);
    return `Scheduled maintenance on ${day.format(start)} from ${time.format(start)} to ${time.format(end)}. Do not use SmartDock during this time - any attempt may have consequences.`;
  }
  return `Scheduled maintenance on ${day.format(start)} starting at ${time.format(start)}. Do not use SmartDock during this time - any attempt may have consequences.`;
}
