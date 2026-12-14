const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** Stable, locale-independent date for server rendering (UTC, so server and client agree). */
export function formatDateTime(date: Date): string {
  return `${dateTime.format(date)} UTC`;
}
