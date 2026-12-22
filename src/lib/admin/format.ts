/** Display helpers for the admin user and activity pages. All times are shown in IST. */

const TZ = "Asia/Kolkata";

export const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: TZ,
});
export const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
export const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: TZ });
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });

/** "just now", "5 min ago", "3 h ago", "2 days ago", then a date. */
export function ago(d: Date | null | undefined, now = Date.now()) {
  if (!d) return "Never";
  const s = Math.round((now - d.getTime()) / 1000);
  if (s < 60) return "Just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  if (days < 14) return `${days} day${days === 1 ? "" : "s"} ago`;
  return dateFmt.format(d);
}

/** "Today", "Yesterday" or a date: headings for the activity list. */
export function dayLabel(d: Date, now = new Date()) {
  const key = dayKeyFmt.format(d);
  if (key === dayKeyFmt.format(now)) return "Today";
  if (key === dayKeyFmt.format(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(d);
}
export const dayKey = (d: Date) => dayKeyFmt.format(d);

/** "Chrome on Android" from a user-agent string: enough to tell a student's devices apart. */
export function deviceLabel(ua: string | null | undefined) {
  if (!ua) return "Unknown device";
  const os = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPod/i.test(ua)
      ? "iPhone"
      : /iPad/i.test(ua)
        ? "iPad"
        : /Windows/i.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/i.test(ua)
            ? "Mac"
            : /CrOS/i.test(ua)
              ? "ChromeOS"
              : /Linux/i.test(ua)
                ? "Linux"
                : null;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS/.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS/.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : /node|undici|curl|python|razorpay/i.test(ua)
                ? "Server"
                : null;
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? ua.slice(0, 40);
}

export const providerLabel = (p: string) => (p === "email" ? "Email" : p === "google" ? "Google" : p);

export const CATEGORY_LABEL = {
  auth: "Sign-in",
  student: "Student",
  admin: "Admin",
  payment: "Payment",
  system: "System",
} as const;

export const CATEGORY_VARIANT = {
  auth: "primary",
  student: "neutral",
  admin: "review",
  payment: "success",
  system: "outline",
} as const;
