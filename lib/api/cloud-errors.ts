// Why a call to one of our Appwrite Functions (chat, scan-label) failed, so the
// UI can say something more useful than "try again".
export type CloudFnError = "unverified" | "rate_limited" | "unavailable" | "failed";

// Maps a function execution's status/body onto a CloudFnError.
export function classifyCloudError(status: number, body: { _error?: string; reason?: string }): CloudFnError {
  if (body._error === "email_unverified") return "unverified";
  if (body._error === "rate_limited" && status === 429) return "rate_limited";
  if (status === 503 || body._error === "unavailable") return "unavailable";
  return "failed";
}

export function cloudErrorMessage(err: CloudFnError, what: string): string {
  switch (err) {
    case "unverified":
      return `Verify your email to use ${what}. Check your inbox for the link.`;
    case "rate_limited":
      return `You've reached the limit for ${what} for now. Try again a little later.`;
    case "unavailable":
      return `${what.charAt(0).toUpperCase()}${what.slice(1)} is temporarily unavailable. Try again in a minute.`;
    default:
      return "Sorry, something went wrong. Check your connection and try again.";
  }
}
