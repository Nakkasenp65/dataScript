// lib/merge-logic.js
import {
  toIntMaybe,
  cleanStr,
  normalizeCapacity,
  normalizeColor,
} from "./csv.js";

// lightweight header resolver
function normKey(k) {
  return String(k).toLowerCase().replace(/\s+/g, "");
}
function getVal(row, keysOrRegex = []) {
  const keys = Object.keys(row);
  for (const k of keys) {
    const nk = normKey(k);
    for (const cand of keysOrRegex) {
      if (typeof cand === "string" && normKey(cand) === nk) return row[k];
      if (cand instanceof RegExp && cand.test(nk)) return row[k];
    }
  }
  return undefined;
}

// Column aliases
const BRAND_KEYS = ["Brand", "brand", "ยี่ห้อ", "แบรนด์"];
const MODEL_KEYS_I = ["รุ่น", "model", "โมเดล"]; // images
const MODEL_KEYS_F = ["Model", "รุ่น", "โมเดล"]; // finance
const CAPACITY_KEYS_I = ["ความจุ", "capacity", /แรม.*รอม/i];
const CAPACITY_KEYS_F = ["capacity", "ความจุ", /แรม.*รอม/i];
const COLOR_KEYS = ["สี", "color", "สีเครื่อง"];
const IMAGE_KEYS = ["รูป", "imageUrl", "image", "img", "image_url"];

const PRICE_KEYS = ["price", "ราคา", "retailPrice"];
const DP_AMOUNT_KEYS = [
  "downPaymentAmount",
  "ยอดดาวน์",
  "เงินดาวน์",
  "ดาวน์บาท",
];
const DP_PERCENT_KEYS = [
  "downPaymentPercent",
  "downPaymentPercentage",
  "เปอร์เซ็นต์ดาวน์",
  "ดาวน์%",
];
const INST6_KEYS = ["installment6Months", /install.*6/i, /ผ่อน.*6/];
const INST10_KEYS = ["installment10Months", /install.*10/i, /ผ่อน.*10/];

// ---------- Normalizers for each CSV ----------
export function normalizeImageRow(row) {
  const brand = cleanStr(getVal(row, BRAND_KEYS)); // usually empty in images
  const model = cleanStr(getVal(row, MODEL_KEYS_I));
  const capacity = normalizeCapacity(getVal(row, CAPACITY_KEYS_I));
  const color = normalizeColor(getVal(row, COLOR_KEYS));
  const imageUrl = cleanStr(getVal(row, IMAGE_KEYS));
  return { brand, model, capacity, color, imageUrl };
}

export function normalizeFinanceRow(row) {
  const brand = cleanStr(getVal(row, BRAND_KEYS));
  const model = cleanStr(getVal(row, MODEL_KEYS_F));
  const capacity = normalizeCapacity(getVal(row, CAPACITY_KEYS_F));

  const price = toIntMaybe(getVal(row, PRICE_KEYS));
  const dpAmt = toIntMaybe(getVal(row, DP_AMOUNT_KEYS));
  let dpPct = toIntMaybe(getVal(row, DP_PERCENT_KEYS));
  const inst6 = toIntMaybe(getVal(row, INST6_KEYS));
  const inst10 = toIntMaybe(getVal(row, INST10_KEYS));

  if (dpPct == null && price != null && dpAmt != null && price > 0) {
    dpPct = Math.round((dpAmt / price) * 100);
  }

  return {
    brand,
    model,
    capacity,
    price: price ?? undefined,
    downPaymentAmount: dpAmt ?? undefined,
    downPaymentPercent: dpPct ?? undefined,
    installment6Months: inst6 ?? undefined,
    installment10Months: inst10 ?? undefined,
  };
}

// ---------- Final record merge ----------
export function mergeVariantWithFinance(imgVariant, finRow) {
  return {
    brand: finRow.brand || imgVariant.brand || undefined,
    model: finRow.model || imgVariant.model || undefined, // keep finance model (may include "2nd")
    capacity: finRow.capacity || imgVariant.capacity || undefined,
    color: imgVariant.color || undefined,
    imageUrl: imgVariant.imageUrl || undefined,
    price: finRow.price ?? undefined,
    downPaymentAmount: finRow.downPaymentAmount ?? undefined,
    downPaymentPercent: finRow.downPaymentPercent ?? undefined,
    installment6Months: finRow.installment6Months ?? undefined,
    installment10Months: finRow.installment10Months ?? undefined,
  };
}
