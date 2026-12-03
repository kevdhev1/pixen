import type { SheetDimensions } from "@/pixen/models/index.js";

export type ChunkDimensions = {
  readonly widthPx: number;
  readonly heightPx: number;
};

/*
 * Result of fitting one chunk onto one PDF page.
 *
 * - `page*Pt`: size of the PDF page (may be A4 or smaller for the last chunk).
 * - `image*Pt`: size of the image as drawn on the page.
 * - `scale`: single factor applied to both axes (pt per px).
 * - `isLast`: mirrors the input flag, for callers that need it downstream.
 */
export type PageFit = {
  readonly pageWidthPt: number;
  readonly pageHeightPt: number;
  readonly imageWidthPt: number;
  readonly imageHeightPt: number;
  readonly scale: number;
  readonly isLast: boolean;
};

/* Computes how a chunk is scaled onto a sheet */
export function fitChunkToSheet(
  chunk: ChunkDimensions,
  sheet: SheetDimensions,
  isLast: boolean,
): PageFit {
  if (!Number.isFinite(chunk.widthPx) || chunk.widthPx <= 0) {
    throw new Error(`chunk.widthPx must be a positive finite number, got ${chunk.widthPx}`);
  }
  if (!Number.isFinite(chunk.heightPx) || chunk.heightPx <= 0) {
    throw new Error(`chunk.heightPx must be a positive finite number, got ${chunk.heightPx}`);
  }
  if (!Number.isFinite(sheet.widthPt) || sheet.widthPt <= 0) {
    throw new Error(`sheet.widthPt must be a positive finite number, got ${sheet.widthPt}`);
  }
  if (!Number.isFinite(sheet.heightPt) || sheet.heightPt <= 0) {
    throw new Error(`sheet.heightPt must be a positive finite number, got ${sheet.heightPt}`);
  }

  const scale = sheet.widthPt / chunk.widthPx;
  const imageWidthPt = sheet.widthPt;
  const imageHeightPt = chunk.heightPx * scale;

  if (isLast) {
    return {
      pageWidthPt: sheet.widthPt,
      pageHeightPt: imageHeightPt,
      imageWidthPt,
      imageHeightPt,
      scale,
      isLast: true,
    };
  }

  return {
    pageWidthPt: sheet.widthPt,
    pageHeightPt: sheet.heightPt,
    imageWidthPt,
    imageHeightPt,
    scale,
    isLast: false,
  };
}
