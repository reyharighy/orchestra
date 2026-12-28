export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const PASSWORD_PLACEHOLDER = `At least ${MIN_PASSWORD_LENGTH} characters`;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_PROFILE_NAME_LENGTH = 80;

const UPPERCASE_PATTERN = /\p{Lu}/u;
const NUMBER_PATTERN = /\p{Nd}/u;
const SYMBOL_PATTERN = /[\p{P}\p{S}]/u;

export const EMAIL_VERIFICATION_TTL_SECONDS = 15 * 60;
export const PASSWORD_RESET_TTL_SECONDS = 15 * 60;
export const SET_PASSWORD_TTL_SECONDS = 15 * 60;
export const EMAIL_RESEND_COOLDOWN_SECONDS = 60;
export const PASSWORD_RESET_RESEND_COOLDOWN_SECONDS = 15;
export const ORGANIZATION_INVITATION_TTL_SECONDS = 24 * 60 * 60;
export const INVITATION_RESEND_COOLDOWN_SECONDS = 60;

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

export type PasswordRequirementId =
  "length" | "uppercase" | "number" | "symbol";

export type PasswordRequirement = {
  id: PasswordRequirementId;
  label: string;
  met: boolean;
};

export function getPasswordRequirementStatus(
  password: string,
): Record<PasswordRequirementId, boolean> {
  return {
    length:
      password.length >= MIN_PASSWORD_LENGTH &&
      password.length <= MAX_PASSWORD_LENGTH,
    uppercase: UPPERCASE_PATTERN.test(password),
    number: NUMBER_PATTERN.test(password),
    symbol: SYMBOL_PATTERN.test(password),
  };
}

export function getPasswordRequirements(
  password: string,
): PasswordRequirement[] {
  const status = getPasswordRequirementStatus(password);
  return [
    {
      id: "length",
      label: `${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} characters`,
      met: status.length,
    },
    { id: "uppercase", label: "Uppercase letter", met: status.uppercase },
    { id: "number", label: "Number", met: status.number },
    { id: "symbol", label: "Symbol", met: status.symbol },
  ];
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
  const status = getPasswordRequirementStatus(password);
  if (!status.uppercase) {
    return "Password must include an uppercase letter.";
  }
  if (!status.number) {
    return "Password must include a number.";
  }
  if (!status.symbol) {
    return "Password must include a symbol.";
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return "Passwords do not match.";
  }
  return null;
}

export function isPasswordValid(password: unknown): boolean {
  return getPasswordError(password) === null;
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
