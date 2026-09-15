// Port of Validators.kt (RFID) plus small helpers the dashboard needs.
export const CATEGORIES = ["Audio Visual", "IT Equipment", "Accessories"];

/** Blank is allowed (no card linked). Otherwise 4–32 chars of alphanumerics
 *  with optional space, colon or dash separators, e.g. "04 A3 2B 1C". */
export function isValidRfidUid(value) {
  const v = (value || "").trim();
  if (v === "") return true;
  if (v.length < 4 || v.length > 32) return false;
  if (!/^[A-Za-z0-9 :-]+$/.test(v)) return false;
  return /[A-Za-z0-9]/.test(v);
}

export const normalizeRfidUid = (value) => (value || "").trim().toUpperCase();

export function isValidName(value) {
  const v = (value || "").trim();
  return v.length >= 1 && v.length <= 40 && /[A-Za-z]/.test(v);
}

export const boxId = (n) => `box_${String(n).padStart(2, "0")}`;

export const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((v || "").trim());
