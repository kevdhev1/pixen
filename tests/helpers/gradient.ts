import type { Page } from "playwright";

/**
 * Renders a smooth vertical grayscale gradient. The gradient is tall enough
 * to produce many chunks, and it uses a single continuous linear ramp so that
 * each captured row should match the analytic value (rounded to nearest) with
 * at most ±1 level of per-channel variation from Chromium's internal tile
 * boundaries.
 */
export async function setGradientPage(
  page: Page,
  totalCssHeight: number,
  cssWidth: number,
): Promise<void> {
  await page.setContent(`
    <!doctype html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          html, body { margin: 0; padding: 0; }
          .gradient {
            width: ${cssWidth}px;
            height: ${totalCssHeight}px;
            background: linear-gradient(180deg, #000000 0%, #ffffff 100%);
          }
        </style>
      </head>
      <body><div class="gradient"></div></body>
    </html>
  `);
}
