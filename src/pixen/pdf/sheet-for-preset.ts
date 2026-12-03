import {
  SHEET_DIMENSIONS,
  type SheetDimensions,
  type ViewportPreset,
} from "@/pixen/models/index.js";

/**
 * Returns the sheet dimensions for a preset.
 *
 * Orientation is encoded by swapping width and height — NOT by using the PDF
 * `Rotate` attribute. A landscape sheet is `{ width: 841.89, height: 595.28 }`,
 * not a portrait sheet rotated 90°. This is a deliberate choice:
 * page rotation is interpreted inconsistently across viewers (some apply it to
 * the content, some to the page box, some not at all), whereas an explicit
 * width/height is unambiguous everywhere.
 *
 * The mapping is one-to-one: `preset.sheetFormat` is already the correct
 * `SheetFormat` literal ("A4_PORTRAIT" | "A4_LANDSCAPE"), so this is a lookup.
 */

export function sheetDimensionsForPreset(preset: ViewportPreset): SheetDimensions {
  return SHEET_DIMENSIONS[preset.sheetFormat];
}
