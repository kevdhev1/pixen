import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withBrowser } from "@/pixen/capture/browser.js";
import { captureBlocks } from "@/pixen/capture/capture-blocks.js";
import { withPage } from "@/pixen/capture/page.js";
import { presetToContextOptions } from "@/pixen/capture/viewport.js";
import { PRESET_DESKTOP, PRESET_MOBILE, PRESET_TABLET } from "@/pixen/models/index.js";
import { withWorkspace } from "@/pixen/workspace.js";
import {
  BAND_HEIGHT_CSS,
  bandColor,
  countRowsMatchingColor,
  readPixel,
  setBandsPage,
} from "../../helpers/bands.js";
import { type FixturesServer, startFixturesServer } from "../../helpers/fixtures-server.js";
import { geometryOf, makePageInfo } from "../../helpers/geometry.js";

// ───────────── Band boundary tests (no server needed) ─────────────

describe.each([
  { name: "desktop", preset: PRESET_DESKTOP },
  { name: "tablet", preset: PRESET_TABLET },
  { name: "mobile", preset: PRESET_MOBILE },
])("captureBlocks — band boundaries ($name)", ({ preset }) => {
  const geom = geometryOf(preset);
  const bandHeightDevice = BAND_HEIGHT_CSS * geom.dpr;
  const remainderCss = 500;
  const totalCss = 2 * geom.blockHeightCss + remainderCss;
  const totalDevice = totalCss * geom.dpr;

  it("first and last pixel of every chunk match the expected band", async () => {
    await withWorkspace(async (ws) => {
      await withBrowser(async (browser) => {
        await withPage(
          browser,
          async ({ page }) => {
            await setBandsPage(page, totalDevice, geom.dpr, geom.chunkWidthDevice);

            const measured = await page.evaluate(() => document.documentElement.scrollHeight);
            expect(measured).toBe(totalCss);

            const result = await captureBlocks(page, preset, makePageInfo(totalCss), ws.path);

            const midX = Math.floor(geom.chunkWidthDevice / 2);
            let absoluteY = 0;

            for (const chunk of result.chunks) {
              const firstBandIndex = Math.floor(absoluteY / bandHeightDevice);
              const lastBandIndex = Math.floor((absoluteY + chunk.heightPx - 1) / bandHeightDevice);

              const buf = await readFile(chunk.path);

              const firstPixel = await readPixel(buf, midX, 0);
              expect(firstPixel).toEqual(bandColor(firstBandIndex));

              const lastPixel = await readPixel(buf, midX, chunk.heightPx - 1);
              expect(lastPixel).toEqual(bandColor(lastBandIndex));

              absoluteY += chunk.heightPx;
            }

            expect(absoluteY + result.omittedDevicePx).toBe(totalDevice);
          },
          { contextOptions: presetToContextOptions(preset) },
        );
      });
    });
  });
});

// ───────────── Sticky / fixed tests (uses fixtures-server) ─────────────

const STICKY_RGB = { r: 0xdc, g: 0x26, b: 0x26 }; // #dc2626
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
])("captureBlocks — sticky and fixed appear once ($name)", ({ preset }) => {
  it("sticky header and fixed footer each render in exactly one vertical span", async () => {
    await withWorkspace(async (ws) => {
      await withBrowser(async (browser) => {
        await withPage(
          browser,
          async ({ page }) => {
            await page.goto(`${server.baseUrl}/sticky-fixed`, { waitUntil: "load" });

            // Measure the real DOM heights so we can compare against what is
            // actually captured (padding, font metrics, etc. can shift them).
            const dom = await page.evaluate(() => {
              const header = document.querySelector("header");
              const footer = document.querySelector("footer");
              const hRect = header?.getBoundingClientRect();
              const fRect = footer?.getBoundingClientRect();

              return {
                stickyCss: hRect ? hRect.height : 0,
                fixedCss: fRect ? fRect.height : 0,
                docHeightCss: document.documentElement.scrollHeight,
              };
            });

            expect(dom.stickyCss).toBeGreaterThan(0);
            expect(dom.fixedCss).toBeGreaterThan(0);

            const pageInfo = {
              ...makePageInfo(dom.docHeightCss),
              documentHeight: dom.docHeightCss,
            };

            const result = await captureBlocks(page, preset, pageInfo, ws.path);

            // Sample inside the left padding (1rem = 16 CSS px), where the
            // background is solid and not covered by text glyphs.
            const sampleXDevice = 10;

            let stickyRowsTotal = 0;
            let fixedRowsTotal = 0;

            for (const chunk of result.chunks) {
              const buf = await readFile(chunk.path);
              stickyRowsTotal += await countRowsMatchingColor(buf, sampleXDevice, STICKY_RGB);
              fixedRowsTotal += await countRowsMatchingColor(buf, sampleXDevice, FIXED_RGB);
            }

            const expectedSticky = Math.round(dom.stickyCss * preset.deviceScaleFactor);
            const expectedFixed = Math.round(dom.fixedCss * preset.deviceScaleFactor);

            expect(stickyRowsTotal).toBe(expectedSticky);
            expect(fixedRowsTotal).toBe(expectedFixed);
          },
          { contextOptions: presetToContextOptions(preset) },
        );
      });
    });
  });
});
