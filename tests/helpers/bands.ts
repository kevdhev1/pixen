import type { Page } from "playwright";
import sharp from "sharp";

/* Height of each color band, in CSS pixels. */
export const BAND_HEIGHT_CSS = 100;

/* Deterministic color for band `index` */
export function bandColor(index: number): { r: number; g: number; b: number } {
  return {
    r: (index * 37 + 50) % 256,
    g: (index * 61 + 100) % 256,
    b: (index * 89 + 150) % 256,
  };
}

/*
 * Builds a PNG where each row of `bandHeightDevice` rows is a solid band of
 * the color returned by `bandColor(index)`. No gradients, no antialiasing, no
 * subpixel blending: each row is a flat color, so pixel assertions are exact.
 */
export async function buildBandsPng(
  totalDeviceRows: number,
  widthDevice: number,
  bandHeightDevice: number,
): Promise<Buffer> {
  const buf = Buffer.alloc(totalDeviceRows * widthDevice * 3);

  for (let y = 0; y < totalDeviceRows; y++) {
    const bandIndex = Math.floor(y / bandHeightDevice);
    const { r, g, b } = bandColor(bandIndex);

    for (let x = 0; x < widthDevice; x++) {
      const off = (y * widthDevice + x) * 3;
      buf[off] = r;
      buf[off + 1] = g;
      buf[off + 2] = b;
    }
  }

  return sharp(buf, { raw: { width: widthDevice, height: totalDeviceRows, channels: 3 } })
    .png()
    .toBuffer();
}

/* Renders the bands PNG into the page as an `<img>` scaled 1:1. */
export async function setBandsPage(
  page: Page,
  totalDeviceRows: number,
  dpr: number,
  widthDevice: number,
  bandHeightCss: number = BAND_HEIGHT_CSS,
): Promise<void> {
  const bandHeightDevice = bandHeightCss * dpr;
  const png = await buildBandsPng(totalDeviceRows, widthDevice, bandHeightDevice);
  const b64 = png.toString("base64");
  const cssWidth = widthDevice / dpr;
  const cssHeight = totalDeviceRows / dpr;

  await page.setContent(`
    <!doctype html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          body { margin: 0; }
          img {
            display: block;
            width: ${cssWidth}px;
            height: ${cssHeight}px;
            image-rendering: pixelated;
          }
        </style>
      </head>
      <body><img src="data:image/png;base64,${b64}" /></body>
    </html>
  `);
}

/* Reads a single pixel at (x, y) from a PNG buffer. */
export async function readPixel(
  pngBuffer: Buffer,
  x: number,
  y: number,
): Promise<{ r: number; g: number; b: number }> {
  const { data } = await sharp(pngBuffer)
    .extract({ left: x, top: y, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });

  return { r: data[0] ?? 0, g: data[1] ?? 0, b: data[2] ?? 0 };
}

/**
 * Counts how many rows in a single column at `xDevice` match `target` within
 * `tolerance` per channel. Used to verify sticky/fixed appear exactly once.
 */
export async function countRowsMatchingColor(
  pngBuffer: Buffer,
  xDevice: number,
  target: { r: number; g: number; b: number },
  tolerance = 2,
): Promise<number> {
  const meta = await sharp(pngBuffer).metadata();
  const height = meta.height ?? 0;
  const { data, info } = await sharp(pngBuffer)
    .extract({ left: xDevice, top: 0, width: 1, height })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const channels = info.channels;

  let count = 0;
  for (let y = 0; y < height; y++) {
    const off = y * channels;
    const r = data[off] ?? 0;
    const g = data[off + 1] ?? 0;
    const b = data[off + 2] ?? 0;

    if (
      Math.abs(r - target.r) <= tolerance &&
      Math.abs(g - target.g) <= tolerance &&
      Math.abs(b - target.b) <= tolerance
    ) {
      count++;
    }
  }

  return count;
}
