import { describe, expect, it } from "vitest";
import { A4_LANDSCAPE, A4_PORTRAIT } from "@/pixen/models/index.js";
import { fitChunkToSheet } from "@/pixen/pdf/page-fit.js";

/* Explicit upper bound from the project spec for the residual white strip */
const MAX_GAP_PT = 1;

// ───────────── Normal chunks ─────────────

describe.each([
  {
    name: "desktop",
    chunk: { widthPx: 1440, heightPx: 1018 },
    sheet: A4_LANDSCAPE,
    expectedScaleApprox: 841.89 / 1440,
    expectedGapApproxPt: 0.11,
  },
  {
    name: "tablet",
    chunk: { widthPx: 1536, heightPx: 2172 },
    sheet: A4_PORTRAIT,
    expectedScaleApprox: 595.28 / 1536,
    expectedGapApproxPt: 0.13,
  },
  {
    name: "mobile",
    chunk: { widthPx: 780, heightPx: 1103 },
    sheet: A4_PORTRAIT,
    expectedScaleApprox: 595.28 / 780,
    expectedGapApproxPt: 0.1,
  },
])(
  "fitChunkToSheet — normal chunk ($name)",
  ({ chunk, sheet, expectedScaleApprox, expectedGapApproxPt }) => {
    const fit = fitChunkToSheet(chunk, sheet, false);

    it("uses the preset-derived scale (sheet width / chunk width)", () => {
      expect(fit.scale).toBeCloseTo(expectedScaleApprox, 5);
    });

    it("scales the image to the sheet width", () => {
      expect(fit.imageWidthPt).toBeCloseTo(sheet.widthPt, 5);
    });

    it("scales the image height by the same factor", () => {
      expect(fit.imageHeightPt).toBeCloseTo(chunk.heightPx * fit.scale, 5);
    });

    it("uses the full sheet as the page", () => {
      expect(fit.pageWidthPt).toBe(sheet.widthPt);
      expect(fit.pageHeightPt).toBe(sheet.heightPt);
    });

    it("leaves a positive, sub-1-pt white strip at the bottom", () => {
      const gap = sheet.heightPt - fit.imageHeightPt;
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThanOrEqual(MAX_GAP_PT);
    });

    it(`gap is approximately ${expectedGapApproxPt} pt (brief reference)`, () => {
      const gap = sheet.heightPt - fit.imageHeightPt;
      expect(gap).toBeCloseTo(expectedGapApproxPt, 1);
    });

    it("does not crop the image (fits within the page)", () => {
      expect(fit.imageHeightPt).toBeLessThanOrEqual(sheet.heightPt);
      expect(fit.imageWidthPt).toBeLessThanOrEqual(sheet.widthPt);
    });

    it("flags the chunk as non-last", () => {
      expect(fit.isLast).toBe(false);
    });
  },
);

// ───────────── Last (partial) chunks ─────────────

describe.each([
  { name: "desktop/short", chunk: { widthPx: 1440, heightPx: 400 }, sheet: A4_LANDSCAPE },
  { name: "desktop/full", chunk: { widthPx: 1440, heightPx: 1018 }, sheet: A4_LANDSCAPE },
  { name: "tablet/short", chunk: { widthPx: 1536, heightPx: 400 }, sheet: A4_PORTRAIT },
  { name: "tablet/full", chunk: { widthPx: 1536, heightPx: 2172 }, sheet: A4_PORTRAIT },
  { name: "mobile/short", chunk: { widthPx: 780, heightPx: 400 }, sheet: A4_PORTRAIT },
  { name: "mobile/medium", chunk: { widthPx: 780, heightPx: 800 }, sheet: A4_PORTRAIT },
  { name: "mobile/full", chunk: { widthPx: 780, heightPx: 1103 }, sheet: A4_PORTRAIT },
])("fitChunkToSheet — last chunk ($name)", ({ chunk, sheet }) => {
  const fit = fitChunkToSheet(chunk, sheet, true);

  it("scales to the sheet width", () => {
    expect(fit.imageWidthPt).toBeCloseTo(sheet.widthPt, 5);
  });

  it("page height equals the scaled image height", () => {
    expect(fit.pageHeightPt).toBeCloseTo(fit.imageHeightPt, 5);
  });

  it("image fills the page exactly (no white strip)", () => {
    expect(fit.imageWidthPt).toBeCloseTo(fit.pageWidthPt, 5);
    expect(fit.imageHeightPt).toBeCloseTo(fit.pageHeightPt, 5);
  });

  it("preserves the input aspect ratio", () => {
    const inputAspect = chunk.widthPx / chunk.heightPx;
    const outputAspect = fit.pageWidthPt / fit.pageHeightPt;
    expect(outputAspect).toBeCloseTo(inputAspect, 5);
  });

  it("flags the chunk as last", () => {
    expect(fit.isLast).toBe(true);
  });
});

// ───────────── Edge cases ─────────────

describe("fitChunkToSheet — edge cases", () => {
  it("accepts a last chunk taller than the sheet (page grows to fit)", () => {
    const fit = fitChunkToSheet({ widthPx: 780, heightPx: 5000 }, A4_PORTRAIT, true);
    expect(fit.pageHeightPt).toBeGreaterThan(A4_PORTRAIT.heightPt);
    expect(fit.pageHeightPt).toBeCloseTo(fit.imageHeightPt, 5);
  });

  it("a normal chunk matching the sheet's aspect ratio produces zero gap", () => {
    // Construct a chunk whose aspect matches A4 portrait exactly.
    const chunkWidthPx = 780;
    const exactHeightPx = (chunkWidthPx * A4_PORTRAIT.heightPt) / A4_PORTRAIT.widthPt;
    const fit = fitChunkToSheet(
      { widthPx: chunkWidthPx, heightPx: exactHeightPx },
      A4_PORTRAIT,
      false,
    );
    const gap = A4_PORTRAIT.heightPt - fit.imageHeightPt;
    expect(Math.abs(gap)).toBeLessThan(1e-9);
  });
});

// ───────────── Input validation ─────────────

describe("fitChunkToSheet — validation", () => {
  it("throws on non-positive chunk width", () => {
    expect(() => fitChunkToSheet({ widthPx: 0, heightPx: 100 }, A4_PORTRAIT, false)).toThrow(
      /chunk\.widthPx/,
    );
  });

  it("throws on non-positive chunk height", () => {
    expect(() => fitChunkToSheet({ widthPx: 100, heightPx: -1 }, A4_PORTRAIT, false)).toThrow(
      /chunk\.heightPx/,
    );
  });

  it("throws on non-positive sheet width", () => {
    expect(() =>
      fitChunkToSheet({ widthPx: 100, heightPx: 100 }, { widthPt: 0, heightPt: 100 }, false),
    ).toThrow(/sheet\.widthPt/);
  });

  it("throws on non-positive sheet height", () => {
    expect(() =>
      fitChunkToSheet({ widthPx: 100, heightPx: 100 }, { widthPt: 100, heightPt: 0 }, false),
    ).toThrow(/sheet\.heightPt/);
  });

  it("throws on NaN", () => {
    expect(() => fitChunkToSheet({ widthPx: NaN, heightPx: 100 }, A4_PORTRAIT, false)).toThrow(
      /chunk\.widthPx/,
    );
    expect(() => fitChunkToSheet({ widthPx: 100, heightPx: Infinity }, A4_PORTRAIT, false)).toThrow(
      /chunk\.heightPx/,
    );
  });
});
