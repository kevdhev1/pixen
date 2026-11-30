import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withBrowser } from "@/pixen/capture/browser.js";
import { captureBlocks } from "@/pixen/capture/capture-blocks.js";
import { withPage } from "@/pixen/capture/page.js";
import { presetToContextOptions } from "@/pixen/capture/viewport.js";
import { PRESET_DESKTOP, PRESET_MOBILE, PRESET_TABLET } from "@/pixen/models/index.js";
import { withWorkspace } from "@/pixen/workspace.js";
import { countRowsMatchingColor } from "../../helpers/bands.js";
import { type FixturesServer, startFixturesServer } from "../../helpers/fixtures-server.js";
import { makePageInfo } from "../../helpers/geometry.js";

const FIXED_RGB = { r: 0x16, g: 0xa3, b: 0x4a }; // #16a34a

let server: FixturesServer;

beforeAll(async () => {
  server = await startFixturesServer();
});

afterAll(async () => {
  await server.close();
});

describe.each([
  { name: "desktop", preset: PRESET_DESKTOP },
  { name: "tablet", preset: PRESET_TABLET },
  { name: "mobile", preset: PRESET_MOBILE },
])("captureBlocks — fixed does not repeat on tall pages ($name)", ({ preset }) => {
  it("fixed footer appears only in the chunk(s) holding its first-viewport position", async () => {
    await withWorkspace(async (ws) => {
      await withBrowser(async (browser) => {
        await withPage(
          browser,
          async ({ page }) => {
            await page.goto(`${server.baseUrl}/sticky-fixed-tall`, {
              waitUntil: "load",
            });

            const dom = await page.evaluate(() => {
              const header = document.querySelector("header");
              const footer = document.querySelector("footer");
              const hRect = header?.getBoundingClientRect();
              const fRect = footer?.getBoundingClientRect();

              return {
                stickyHeightCss: hRect ? hRect.height : 0,
                fixedHeightCss: fRect ? fRect.height : 0,
                docHeightCss: document.documentElement.scrollHeight,
              };
            });

            // Sanity: the fixture must be tall enough to cross the 4096 CSS
            // px tile boundary and, at DPR 2, the 16,384 device px threshold.
            expect(dom.docHeightCss).toBeGreaterThan(12000);

            if (preset.deviceScaleFactor >= 2) {
              expect(dom.docHeightCss * preset.deviceScaleFactor).toBeGreaterThan(16384);
            }
            expect(dom.fixedHeightCss).toBeGreaterThan(0);

            const result = await captureBlocks(
              page,
              preset,
              makePageInfo(dom.docHeightCss),
              ws.path,
            );

            // The fixed footer sits at y = viewportH - fixedH within the
            // first viewport (Chromium renders fixed elements relative to
            // the scroll origin for a full-page capture).
            const fixedTopCss = preset.viewport.height - dom.fixedHeightCss;
            const fixedBottomCss = fixedTopCss + dom.fixedHeightCss;

            // Chunks whose CSS range overlaps [fixedTop, fixedBottom].
            const overlapping: number[] = [];
            let chunkStartCss = 0;

            for (let i = 0; i < result.chunks.length; i++) {
              const chunk = result.chunks[i];
              if (!chunk) continue;
              const chunkEndCss = chunkStartCss + chunk.heightPx / preset.deviceScaleFactor;

              if (fixedBottomCss > chunkStartCss && fixedTopCss < chunkEndCss) {
                overlapping.push(i);
              }
              chunkStartCss = chunkEndCss;
            }

            // It must appear in at least one chunk, at most two (only when
            // the span straddles a chunk border).
            expect(overlapping.length).toBeGreaterThanOrEqual(1);
            expect(overlapping.length).toBeLessThanOrEqual(2);

            const sampleXDevice = 10; // inside the left padding, no text
            let totalFixedRows = 0;

            for (let i = 0; i < result.chunks.length; i++) {
              const chunk = result.chunks[i];
              if (!chunk) continue;
              const buf = await readFile(chunk.path);
              const rows = await countRowsMatchingColor(buf, sampleXDevice, FIXED_RGB);
              totalFixedRows += rows;

              if (overlapping.includes(i)) {
                expect(rows).toBeGreaterThan(0);
              } else {
                expect(rows).toBe(0);
              }
            }

            // Total rows must match the footer's device height exactly —
            // no duplicates (which would overflow) and no losses.
            const expectedFixedRows = Math.round(dom.fixedHeightCss * preset.deviceScaleFactor);
            expect(totalFixedRows).toBe(expectedFixedRows);
          },
          { contextOptions: presetToContextOptions(preset) },
        );
      });
    });
  });
});
