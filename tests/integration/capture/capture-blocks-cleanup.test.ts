import { readdir, stat } from "node:fs/promises";
import type { Page } from "playwright";
import { describe, expect, it } from "vitest";
import { withBrowser } from "@/pixen/capture/browser.js";
import { captureBlocks } from "@/pixen/capture/capture-blocks.js";
import { withPage } from "@/pixen/capture/page.js";
import { presetToContextOptions } from "@/pixen/capture/viewport.js";
import { PRESET_DESKTOP } from "@/pixen/models/index.js";
import { withWorkspace } from "@/pixen/workspace.js";
import { makePageInfo } from "../../helpers/geometry.js";

async function renderPage(page: Page, heightCss: number): Promise<void> {
  await page.setContent(`
    <!doctype html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>body { margin: 0; } .tall { height: ${heightCss}px; background: linear-gradient(180deg, #4f46e5, #ec4899); }</style>
      </head>
      <body><div class="tall"></div></body>
    </html>
  `);
}

describe("captureBlocks — workspace cleanup on mid-pipeline failure", () => {
  it("removes the workspace directory even when captureBlocks throws", async () => {
    let capturedPath = "";

    await expect(
      withWorkspace(async (ws) => {
        capturedPath = ws.path;
        await withBrowser(async (browser) => {
          await withPage(
            browser,
            async ({ page }) => {
              // Render a short page but claim it is much taller, so the
              // dimension check inside captureBlocks fails mid-pipeline.
              await renderPage(page, 500);
              await captureBlocks(page, PRESET_DESKTOP, makePageInfo(10000), ws.path);
            },
            { contextOptions: presetToContextOptions(PRESET_DESKTOP) },
          );
        });
      }),
    ).rejects.toMatchObject({ code: "CAPTURE_FAILED" });

    // The workspace directory must be gone (removed by withWorkspace's finally).
    await expect(stat(capturedPath)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("leaves no preset subdirectory behind after a failure", async () => {
    let capturedPath = "";

    await expect(
      withWorkspace(async (ws) => {
        capturedPath = ws.path;
        await withBrowser(async (browser) => {
          await withPage(
            browser,
            async ({ page }) => {
              await renderPage(page, 300);
              await captureBlocks(page, PRESET_DESKTOP, makePageInfo(8000), ws.path);
            },
            { contextOptions: presetToContextOptions(PRESET_DESKTOP) },
          );
        });
      }),
    ).rejects.toMatchObject({ code: "CAPTURE_FAILED" });

    // The whole workspace is deleted; nothing under it should be readable.
    await expect(readdir(capturedPath)).rejects.toMatchObject({ code: "ENOENT" });
  });
});
