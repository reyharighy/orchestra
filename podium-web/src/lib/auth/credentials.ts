export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const PASSWORD_LENGTH_HINT = `Use ${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} characters.`;
export const PASSWORD_PLACEHOLDER = `At least ${MIN_PASSWORD_LENGTH} characters`;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_PROFILE_NAME_LENGTH = 80;

export const EMAIL_VERIFICATION_TTL_SECONDS = 15 * 60;
export const PASSWORD_RESET_TTL_SECONDS = 15 * 60;
export const SET_PASSWORD_TTL_SECONDS = 15 * 60;
export const EMAIL_RESEND_COOLDOWN_SECONDS = 60;
export const PASSWORD_RESET_RESEND_COOLDOWN_SECONDS = 15;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthValidationError";
  }
}

export function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function getEmailError(value: unknown): string | null {
  return getNormalizedEmailError(normalizeEmail(value));
}

function getNormalizedEmailError(email: string): string | null {
  if (!email) return "Enter your email address.";
  if (email.length > MAX_EMAIL_LENGTH) return "Email address is too long.";
  if (!EMAIL_PATTERN.test(email)) return "Enter a valid email address.";
  return null;
}

export function validateEmail(value: unknown): string {
  const email = normalizeEmail(value);
  const error = getNormalizedEmailError(email);
  if (error) throw new AuthValidationError(error);
  return email;
}

export function normalizeProfileName(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

export function getProfileNameError(value: unknown): string | null {
  const name = normalizeProfileName(value);
  if (!name) return "Display name is required.";
  if (name.length > MAX_PROFILE_NAME_LENGTH) {
    return `Display name must be ${MAX_PROFILE_NAME_LENGTH} characters or fewer.`;
  }
  return null;
}

export function validateProfileName(value: unknown): string {
  const name = normalizeProfileName(value);
  const error = getProfileNameError(name);
  if (error) throw new AuthValidationError(error);
  return name;
}

export function getPasswordError(
  password: unknown,
  confirmPassword?: unknown,
): string | null {
  if (typeof password !== "string" || password.length === 0) {
    return "Password is required.";
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`;
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return "Passwords do not match.";
  }
  return null;
}

export function validatePassword(
  password: unknown,
  confirmPassword?: unknown,
): string {
  const error = getPasswordError(password, confirmPassword);
  if (error) throw new AuthValidationError(error);
  return password as string;
}

export function derivePlaceholderName(email: string): string {
  const local = email.split("@")[0] ?? "";
  const cleaned = local
    .replace(/[._+-]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  const fallback = "User";
  const name = cleaned || fallback;
  return name.slice(0, MAX_PROFILE_NAME_LENGTH);
}
