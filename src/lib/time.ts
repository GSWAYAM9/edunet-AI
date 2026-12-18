/** Dates render on the server, so use a fixed display time zone (set APP_TIMEZONE to change). */
export const TZ = process.env.APP_TIMEZONE || "Asia/Kolkata";

/** Today's date (YYYY-MM-DD) in the display time zone. */
export const todayISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
