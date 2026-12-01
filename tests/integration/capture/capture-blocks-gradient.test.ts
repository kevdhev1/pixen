import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { withBrowser } from "@/pixen/capture/browser.js";
import { captureBlocks } from "@/pixen/capture/capture-blocks.js";
import { withPage } from "@/pixen/capture/page.js";
import { takeFullPageScreenshot } from "@/pixen/capture/screenshot.js";
import { presetToContextOptions } from "@/pixen/capture/viewport.js";
import { PRESET_DESKTOP, PRESET_MOBILE, PRESET_TABLET } from "@/pixen/models/index.js";
import { withWorkspace } from "@/pixen/workspace.js";
import { geometryOf, makePageInfo } from "../../helpers/geometry.js";
import { setGradientPage } from "../../helpers/gradient.js";

/*
 * Compares a chunk PNG against the corresponding region of a full-page PNG.
 * Returns the maximum per-channel absolute difference across every pixel.
 */
async function maxChannelDelta(
  chunkBuffer: Buffer,
  fullBuffer: Buffer,
  offsetYDevice: number,
  widthDevice: number,
  heightDevice: number,
): Promise<number> {
  const chunkRaw = await sharp(chunkBuffer).raw().toBuffer();

  const referenceRaw = await sharp(fullBuffer)
    .extract({ left: 0, top: offsetYDevice, width: widthDevice, height: heightDevice })
    .raw()
    .toBuffer();

  if (chunkRaw.length !== referenceRaw.length) {
    throw new Error(
      `buffer length mismatch: chunk=${chunkRaw.length}, reference=${referenceRaw.length}`,
    );
  }

  let maxDelta = 0;
  for (let i = 0; i < chunkRaw.length; i++) {
    const a = chunkRaw[i] ?? 0;
    const b = referenceRaw[i] ?? 0;
    const delta = Math.abs(a - b);
    if (delta > maxDelta) maxDelta = delta;
  }

  return maxDelta;
}

describe.each([
  { name: "desktop", preset: PRESET_DESKTOP },
  { name: "tablet", preset: PRESET_TABLET },
  { name: "mobile", preset: PRESET_MOBILE },
])("captureBlocks — gradient tolerance ≤ 1 level per channel ($name)", ({ preset }) => {
  it("every pixel of every chunk differs from the full-page reference by at most 1", async () => {
    const geom = geometryOf(preset);
    const totalCss = 2 * geom.blockHeightCss + 400;

    await withWorkspace(async (ws) => {
      await withBrowser(async (browser) => {
        await withPage(
          browser,
          async ({ page }) => {
            await setGradientPage(page, totalCss, geom.chunkWidthDevice / geom.dpr);

            const measured = await page.evaluate(() => document.documentElement.scrollHeight);
            expect(measured).toBe(totalCss);

            const fullBuffer = await takeFullPageScreenshot(page);

            const result = await captureBlocks(page, preset, makePageInfo(totalCss), ws.path);

            let absoluteY = 0;
            for (const chunk of result.chunks) {
              const chunkBuffer = await readFile(chunk.path);
              const delta = await maxChannelDelta(
                chunkBuffer,
                fullBuffer,
                absoluteY,
                geom.chunkWidthDevice,
                chunk.heightPx,
              );

              // The spec allows up to 1 level of per-channel drift. Anything
              // larger means the block crop is not consistent with the
              // full-page render and would visibly corrupt gradient content.
              expect(delta).toBeLessThanOrEqual(1);

              absoluteY += chunk.heightPx;
            }
          },
          { contextOptions: presetToContextOptions(preset) },
        );
      });
    });
  });
});
