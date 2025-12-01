// scripts/mergeProducts.js
// Usage:
//   node scripts/mergeProducts.js \
//     --images ./data/imports/productDataWithImageUrl.csv \
//     --finance ./data/imports/productDataWithDownPayment.csv \
//     [--dry]

import fs from "node:fs";
import path from "node:path";
import { prisma } from "../lib/prisma.js";
import {
  parseCsvString,
  normalizeModelKey,
  capacityVariants,
  capacitiesIntersect,
  buildUniqueId,
} from "../lib/csv.js";
import {
  normalizeImageRow,
  normalizeFinanceRow,
  mergeVariantWithFinance,
} from "../lib/merge-logic.js";

function arg(flag, fallback = null) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}
const imagesPath = arg("--images");
const financePath = arg("--finance");
const dryRun = process.argv.includes("--dry");

if (!imagesPath || !financePath) {
  console.error(
    "Usage: node scripts/mergeProducts.js --images image.csv --finance finance.csv [--dry]"
  );
  process.exit(1);
}

const readText = (p) => fs.readFileSync(path.resolve(p), "utf8");

async function main() {
  const imagesCsv = readText(imagesPath);
  const financeCsv = readText(financePath);

  const imagesRows = parseCsvString(imagesCsv).map(normalizeImageRow);
  const financeRows = parseCsvString(financeCsv).map(normalizeFinanceRow);

  // -------- Step 1: build imageMap: modelKey -> [{capacity,color,imageUrl}]
  const imageMap = new Map(); // modelKey -> array of variants

  for (const r of imagesRows) {
    const modelKey = normalizeModelKey(r.model);
    if (!modelKey) continue;

    const variant = {
      model: r.model,
      capacity: r.capacity,
      color: r.color,
      imageUrl: r.imageUrl,
      brand: r.brand,
    };

    if (!imageMap.has(modelKey)) imageMap.set(modelKey, []);
    imageMap.get(modelKey).push(variant);
  }

  // -------- Step 2: walk finance rows, find intersection by model -> filter by capacity
  let matchedModels = 0;
  let mergedRows = 0;
  let skipped = 0;
  const output = [];

  for (const fin of financeRows) {
    const modelKey = normalizeModelKey(fin.model);
    if (!modelKey) {
      skipped++;
      continue;
    }

    const variants = imageMap.get(modelKey);
    if (!variants || variants.length === 0) {
      skipped++;
      continue;
    }

    matchedModels++;

    // Filter by capacity (handles "4/64" vs "64")
    const matchingVariants = variants.filter((v) =>
      capacitiesIntersect(fin.capacity, v.capacity)
    );

    if (matchingVariants.length === 0) {
      // intersection rule: skip if capacity doesn't align
      skipped++;
      continue;
    }

    // Create one product per color variant
    for (const v of matchingVariants) {
      const rec = mergeVariantWithFinance(v, fin);
      rec.uniqueId = buildUniqueId(rec);
      output.push(rec);
      mergedRows++;
    }
  }

  console.log(
    `Images: ${imagesRows.length}, Finance: ${financeRows.length}, ` +
      `models matched: ${matchedModels}, merged rows: ${mergedRows}, skipped: ${skipped}`
  );

  if (dryRun) {
    console.log("Dry-run. First 5 merged rows:");
    console.log(output.slice(0, 5));
    await prisma.$disconnect();
    return;
  }

  // -------- Step 3: upsert to Mongo (Prisma)
  const BATCH = 100;
  let created = 0;
  let updated = 0;

  for (let i = 0; i < output.length; i += BATCH) {
    const slice = output.slice(i, i + BATCH);
    await Promise.all(
      slice.map(async (r) => {
        const data = {
          uniqueId: r.uniqueId,
          brand: r.brand ?? undefined,
          model: r.model ?? undefined,
          capacity: r.capacity ?? undefined,
          color: r.color ?? undefined,
          ...(r.imageUrl ? { imageUrl: r.imageUrl } : {}),
          ...(r.price != null ? { price: r.price } : {}),
          ...(r.downPaymentAmount != null
            ? { downPaymentAmount: r.downPaymentAmount }
            : {}),
          ...(r.downPaymentPercent != null
            ? { downPaymentPercent: r.downPaymentPercent }
            : {}),
          ...(r.installment6Months != null
            ? { installment6Months: r.installment6Months }
            : {}),
          ...(r.installment10Months != null
            ? { installment10Months: r.installment10Months }
            : {}),
        };

        try {
          const existing = await prisma.product.findUnique({
            where: { uniqueId: r.uniqueId },
            select: { id: true },
          });
          if (!existing) {
            await prisma.product.create({ data });
            created++;
          } else {
            await prisma.product.update({
              where: { uniqueId: r.uniqueId },
              data,
            });
            updated++;
          }
        } catch (e) {
          console.error(`Failed upsert for ${r.uniqueId}:`, e.message);
        }
      })
    );
  }

  console.log(`Done. Created: ${created}, Updated: ${updated}`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
