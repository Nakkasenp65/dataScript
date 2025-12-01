// lib/csv.js
import { parse } from "csv-parse/sync";

// ---------- CSV ----------
export function parseCsvString(csvString) {
  return parse(csvString, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });
}

// ---------- Basics ----------
export const cleanStr = (v) => (v == null ? "" : String(v).trim());

export function toIntMaybe(v) {
  if (v === undefined || v === null || v === "") return null;
  const n = parseInt(String(v).replace(/[^\d-]/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

// ---------- Capacity ----------
/**
 * normalizeCapacity("4/64GB") -> "4/64"
 * normalizeCapacity("256GB")  -> "256"
 * normalizeCapacity("RAM 8 ROM 128") -> "8/128"
 */
export function normalizeCapacity(s) {
  const str = cleanStr(s)
    .toLowerCase()
    .replace(/gb|กิกะไบต์/g, "");
  const pair = str.match(/(\d+)\D+(\d+)/); // RAM/ROM style
  if (pair) return `${parseInt(pair[1], 10)}/${parseInt(pair[2], 10)}`;
  const one = str.match(/(\d+)/); // single number (ROM only)
  return one ? String(parseInt(one[1], 10)) : cleanStr(s);
}

// From "4/64" -> ["4/64","64"]; from "64" -> ["64"]
export function capacityVariants(s) {
  const norm = normalizeCapacity(s);
  if (!norm) return [];
  const parts = String(norm).split("/");
  return parts.length === 2 ? [norm, parts[1]] : [norm];
}

// Intersection helper
export function capacitiesIntersect(a, b) {
  const A = new Set(capacityVariants(a).map((x) => x.toLowerCase()));
  const B = new Set(capacityVariants(b).map((x) => x.toLowerCase()));
  for (const v of A) if (B.has(v)) return true;
  return false;
}

// ---------- Colors ----------
const COLOR_ALIASES = new Map([
  ["ดำ", "ดำ"],
  ["black", "ดำ"],
  ["สีดำ", "ดำ"],
  ["ขาว", "ขาว"],
  ["white", "ขาว"],
  ["สีขาว", "ขาว"],
  ["ทอง", "ทอง"],
  ["gold", "ทอง"],
  ["สีทอง", "ทอง"],
  ["เขียว", "เขียว"],
  ["green", "เขียว"],
  ["สีเขียว", "เขียว"],
  ["แดง", "แดง"],
  ["red", "แดง"],
  ["สีแดง", "แดง"],
  ["เหลือง", "เหลือง"],
  ["yellow", "เหลือง"],
  ["สีเหลือง", "เหลือง"],
  ["น้ำเงิน", "น้ำเงิน"],
  ["blue", "น้ำเงิน"],
  ["สีน้ำเงิน", "น้ำเงิน"],
  ["ม่วง", "ม่วง"],
  ["purple", "ม่วง"],
  ["สีม่วง", "ม่วง"],
  ["เทา", "เทา"],
  ["grey", "เทา"],
  ["gray", "เทา"],
  ["สีเทา", "เทา"],
  ["ชมพู", "ชมพู"],
  ["pink", "ชมพู"],
  ["สีชมพู", "ชมพู"],
  ["ส้ม", "ส้ม"],
  ["orange", "ส้ม"],
  ["สีส้ม", "ส้ม"],
  ["เงิน", "เงิน"],
  ["silver", "เงิน"],
  ["สีเงิน", "เงิน"],
]);
export function normalizeColor(s) {
  let v = cleanStr(s).toLowerCase();
  v = v.replace(/^\s*สี/, ""); // drop leading "สี"
  return COLOR_ALIASES.get(v) ?? cleanStr(s);
}

// ---------- Model normalization ----------
export function stripSecondHandTokens(s) {
  return cleanStr(s)
    .replace(/\b2nd\b/gi, "")
    .replace(/second\s*hand/gi, "")
    .replace(/มือสอง/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Normalize model JUST for matching keys */
export function normalizeModelKey(s) {
  let v = stripSecondHandTokens(s).toLowerCase();
  v = v.replace(/["“”'’]/g, ""); // quotes
  v = v.replace(/\+/g, " plus "); // "+" -> "plus"
  v = v.replace(/[^a-z0-9]+/g, " "); // non-alnum to space
  v = v.replace(/\s{2,}/g, " ").trim();
  return v;
}

// ---------- UniqueId ----------
export function buildUniqueId({ brand, model, capacity, color }) {
  const b = cleanStr(brand);
  let m = cleanStr(model);
  if (b && m && !m.toLowerCase().startsWith(b.toLowerCase())) m = `${b} ${m}`;
  const cap = normalizeCapacity(capacity);
  const col = cleanStr(color);
  return [m, cap, col].filter(Boolean).join("-");
}
