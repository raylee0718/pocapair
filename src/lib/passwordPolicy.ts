export interface PasswordCheckResult {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  score: number; // 0..4
  isValid: boolean;
  label: "太弱" | "偏弱" | "中等" | "安全";
}

export function validatePasswordStrength(password: string): PasswordCheckResult {
  const minLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  const score = [minLength, hasUpper, hasLower, hasNumber].filter(Boolean).length;
  const isValid = minLength && hasUpper && hasLower && hasNumber;

  const label: PasswordCheckResult["label"] =
    score <= 1 ? "太弱" : score === 2 ? "偏弱" : score === 3 ? "中等" : "安全";

  return {
    minLength,
    hasUpper,
    hasLower,
    hasNumber,
    score,
    isValid,
    label,
  };
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
