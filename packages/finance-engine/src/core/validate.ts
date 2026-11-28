/** Lightweight dependency-free validation shared by every tool engine. */
export interface Issue {
  field: string;
  message: string;
  level: "error" | "warning";
}

export interface NumRule {
  label?: string;
  min?: number;
  max?: number;
  integer?: boolean;
  required?: boolean; // default true
}

export class Validator {
  issues: Issue[] = [];
  num(field: string, value: unknown, rule: NumRule = {}): boolean {
    const label = rule.label ?? field;
    const required = rule.required !== false;
    if (value === null || value === undefined || (typeof value === "number" && Number.isNaN(value))) {
      if (required) this.issues.push({ field, message: `${label} is required.`, level: "error" });
      return !required;
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      this.issues.push({ field, message: `${label} must be a number.`, level: "error" });
      return false;
    }
    if (rule.integer && !Number.isInteger(value)) {
      this.issues.push({ field, message: `${label} must be a whole number.`, level: "error" });
      return false;
    }
    if (rule.min !== undefined && value < rule.min) {
      this.issues.push({ field, message: `${label} must be at least ${rule.min}.`, level: "error" });
      return false;
    }
    if (rule.max !== undefined && value > rule.max) {
      this.issues.push({ field, message: `${label} must be at most ${rule.max}.`, level: "error" });
      return false;
    }
    return true;
  }
  check(cond: boolean, field: string, message: string, level: Issue["level"] = "error"): boolean {
    if (!cond) this.issues.push({ field, message, level });
    return cond;
  }
  warn(field: string, message: string): void {
    this.issues.push({ field, message, level: "warning" });
  }
  get ok(): boolean {
    return !this.issues.some((i) => i.level === "error");
  }
}

/** Probabilities must each be within [0,1] and (for mutually exclusive outcomes) sum to ≤ 1 or exactly 1. */
export function validateProbabilities(ps: number[], mustSumToOne: boolean): string | null {
  for (const p of ps) if (!(p >= 0 && p <= 1)) return "Each probability must be between 0% and 100%.";
  const s = ps.reduce((a, b) => a + b, 0);
  if (mustSumToOne && Math.abs(s - 1) > 1e-6) return `Probabilities must add up to 100% (currently ${(s * 100).toFixed(1)}%).`;
  if (!mustSumToOne && s > 1 + 1e-6) return `Mutually exclusive probabilities cannot exceed 100% in total (currently ${(s * 100).toFixed(1)}%).`;
  return null;
}
