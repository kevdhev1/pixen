import type { SheetFormat } from "./preset.js";

/*
 * Physical dimensions of a sheet, expressed in PDF points.
 *
 * A PDF point is 1/72 of an inch (PostScript point), so 1 mm = 72 / 25.4 pt
 * exactly. All values here are derived from that constant
 */
export type SheetDimensions = {
  readonly widthPt: number;
  readonly heightPt: number;
};

/** Exact conversion factor: 1 mm = 72 / 25.4 pt. */
const MM_TO_PT = 72 / 25.4;

/** Converts millimeters to PDF points. */
export function mmToPt(mm: number): number {
  return mm * MM_TO_PT;
}

/**
 * A4 portrait (210 × 297 mm).
 * Derived values: 595.27559… × 841.88976… pt, rounded to 2 decimals.
 */
export const A4_PORTRAIT: SheetDimensions = {
  widthPt: 595.28,
  heightPt: 841.89,
};

/**
 * A4 landscape (297 × 210 mm). Same sheet, rotated 90°.
 * Derived values: 841.88976… × 595.27559… pt, rounded to 2 decimals.
 */
export const A4_LANDSCAPE: SheetDimensions = {
  widthPt: 841.89,
  heightPt: 595.28,
};

/** Lookup keyed by the `SheetFormat` literal used across Pixen. */
export const SHEET_DIMENSIONS: Record<SheetFormat, SheetDimensions> = {
  A4_PORTRAIT,
  A4_LANDSCAPE,
};
