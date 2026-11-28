import { describe, expect, it } from "vitest";
import { detectHeightChange } from "@/pixen/capture/height-check.js";

describe("detectHeightChange", () => {
  it("returns null when heights are equal", () => {
    expect(detectHeightChange(5000, 5000, "desktop")).toBeNull();
  });

  it("returns a warning when the page grew", () => {
    const w = detectHeightChange(5000, 5002, "desktop");
    expect(w).not.toBeNull();
    if (!w) throw new Error("expected warning");

    expect(w.code).toBe("HEIGHT_CHANGED_DURING_CAPTURE");
    expect(w.data).toEqual({
      preset: "desktop",
      heightBeforeCss: 5000,
      heightAfterCss: 5002,
      deltaCss: 2,
    });
  });

  it("returns a warning when the page shrank", () => {
    const w = detectHeightChange(5000, 4999, "mobile");
    expect(w).not.toBeNull();
    if (!w) throw new Error("expected warning");
    expect(w.data.deltaCss).toBe(-1);
  });

  it("includes the preset name in the message", () => {
    const w = detectHeightChange(100, 200, "tablet");
    if (!w) throw new Error("expected warning");

    expect(w.message).toContain("tablet");
    expect(w.message).toContain("100");
    expect(w.message).toContain("200");
  });
});
