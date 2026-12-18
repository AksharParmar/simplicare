// One password rule for every screen that sets a password (sign-up, reset).
// Passwords are used exactly as typed — never trimmed.
export function passwordError(p: string): string | null {
  if (p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p)) {
    return "Password must be at least 8 characters and include a letter and a number.";
  }
  if (p.length > 256) return "Password must be 256 characters or fewer.";
  return null;
}
