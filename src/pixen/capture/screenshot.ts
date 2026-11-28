import type { Page } from "playwright";

/* Takes a single full-page screenshot and returns it as a PNG buffer */
export async function takeFullPageScreenshot(page: Page): Promise<Buffer> {
  const opts = {
    fullPage: true,
    type: "png" as const,
    caret: "hide" as const,
    animations: "disabled" as const,
    scale: "device" as const,
  };

  try {
    return await page.screenshot(opts);
  } catch (err) {
    if (err instanceof Error && err.message.includes("Unable to capture screenshot")) {
      await page.waitForTimeout(100);
      return page.screenshot(opts);
    }
    throw err;
  }
}
