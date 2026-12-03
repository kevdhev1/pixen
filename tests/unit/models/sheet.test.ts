import { describe, expect, it } from "vitest";
import { A4_LANDSCAPE, A4_PORTRAIT, mmToPt, SHEET_DIMENSIONS } from "@/pixen/models/index.js";

describe("mmToPt", () => {
  it("converts one inch (25.4 mm) to 72 pt", () => {
    expect(mmToPt(25.4)).toBeCloseTo(72, 5);
  });

  it("converts 0 mm to 0 pt", () => {
    expect(mmToPt(0)).toBe(0);
  });

  it("is linear: doubling the input doubles the output", () => {
    expect(mmToPt(200)).toBeCloseTo(2 * mmToPt(100), 5);
  });
});

describe("A4_PORTRAIT", () => {
  it("width is ~595.28 pt (210 mm)", () => {
    expect(A4_PORTRAIT.widthPt).toBeCloseTo(mmToPt(210), 1);
    expect(A4_PORTRAIT.widthPt).toBe(595.28);
  });

  it("height is ~841.89 pt (297 mm)", () => {
    expect(A4_PORTRAIT.heightPt).toBeCloseTo(mmToPt(297), 1);
    expect(A4_PORTRAIT.heightPt).toBe(841.89);
  });

  it("height is greater than width", () => {
    expect(A4_PORTRAIT.heightPt).toBeGreaterThan(A4_PORTRAIT.widthPt);
  });
});

describe("A4_LANDSCAPE", () => {
  it("width is ~841.89 pt (297 mm)", () => {
    expect(A4_LANDSCAPE.widthPt).toBeCloseTo(mmToPt(297), 1);
    expect(A4_LANDSCAPE.widthPt).toBe(841.89);
  });

  it("height is ~595.28 pt (210 mm)", () => {
    expect(A4_LANDSCAPE.heightPt).toBeCloseTo(mmToPt(210), 1);
    expect(A4_LANDSCAPE.heightPt).toBe(595.28);
  });

  it("width is greater than height", () => {
    expect(A4_LANDSCAPE.widthPt).toBeGreaterThan(A4_LANDSCAPE.heightPt);
  });

  it("is the portrait rotated 90°", () => {
    expect(A4_LANDSCAPE.widthPt).toBe(A4_PORTRAIT.heightPt);
    expect(A4_LANDSCAPE.heightPt).toBe(A4_PORTRAIT.widthPt);
  });
});

describe("SHEET_DIMENSIONS", () => {
  it("maps A4_PORTRAIT to the portrait constants", () => {
    expect(SHEET_DIMENSIONS.A4_PORTRAIT).toBe(A4_PORTRAIT);
  });

  it("maps A4_LANDSCAPE to the landscape constants", () => {
    expect(SHEET_DIMENSIONS.A4_LANDSCAPE).toBe(A4_LANDSCAPE);
  });
});
