import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PresetName, RunOptions } from "@/pixen/models/index.js";
import { generateReference } from "@/pixen/reference.js";
import { type FixturesServer, startFixturesServer } from "../helpers/fixtures-server.js";

// Shared mutable state hoisted so vi.mock can reference it at module init.
const shared = vi.hoisted(() => ({ extraHeightCss: 0 }));

vi.mock("@/pixen/capture/measure.js", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/pixen/capture/measure.js")>();

  return {
    ...mod,
    measureDocumentHeight: vi.fn(async (page: import("playwright").Page) => {
      const real = await mod.measureDocumentHeight(page);
      return real + shared.extraHeightCss;
    }),
  };
});

let server: FixturesServer;

beforeAll(async () => {
  server = await startFixturesServer({ slowDelayMs: 500 });
});

afterAll(async () => {
  await server.close();
});

beforeEach(() => {
  shared.extraHeightCss = 0;
});

function makeOptions(url: string, presetNames: readonly PresetName[] = ["desktop"]): RunOptions {
  return {
    url: new URL(url),
    outputDir: "/tmp/pixen-test-output",
    presetNames,
    verbose: false,
  };
}

describe("generateReference — happy path", () => {
  it("returns pageInfo for a simple page", async () => {
    const result = await generateReference(makeOptions(`${server.baseUrl}/simple`));

    expect(result.results).toHaveLength(1);

    const desktop = result.results[0];
    if (!desktop) throw new Error("expected desktop result");

    expect(desktop.preset).toBe("desktop");
    expect(desktop.pageInfo.title).toBe("Simple fixture");
    expect(desktop.pageInfo.documentHeight).toBeGreaterThan(0);
    expect(desktop.pageInfo.hasHorizontalOverflow).toBe(false);
    expect(result.warnings).toHaveLength(0);

    expect(result.url).toBe(`${server.baseUrl}/simple`);
    expect(result.outputDir).toBe("/tmp/pixen-test-output");
  });

  it("records the final URL after redirects", async () => {
    const result = await generateReference(makeOptions(`${server.baseUrl}/redirect`));

    const desktop = result.results[0];
    if (!desktop) throw new Error("expected desktop result");

    expect(result.url).toBe(`${server.baseUrl}/redirect`);
    expect(desktop.pageInfo.finalUrl).toBe(`${server.baseUrl}/simple`);
  });

  it("reports a tall document for the lazy page", async () => {
    const result = await generateReference(makeOptions(`${server.baseUrl}/lazy`));

    const desktop = result.results[0];
    if (!desktop) throw new Error("expected desktop result");

    expect(desktop.pageInfo.documentHeight).toBeGreaterThan(3000);
  });

  it("returns one result per requested preset, in order", async () => {
    const result = await generateReference(
      makeOptions(`${server.baseUrl}/simple`, ["desktop", "tablet", "mobile"]),
    );

    expect(result.results.map((r) => r.preset)).toEqual(["desktop", "tablet", "mobile"]);

    for (const r of result.results) {
      expect(r.pageInfo.documentHeight).toBeGreaterThan(0);
      expect(r.pageInfo.title).toBe("Simple fixture");
    }
  });

  it("each preset loads the page from scratch (not resized)", async () => {
    const result = await generateReference(
      makeOptions(`${server.baseUrl}/viewport-aware`, ["desktop", "tablet", "mobile"]),
    );

    expect(result.results[0]?.pageInfo.title).toBe("loaded-at-1440");
    expect(result.results[1]?.pageInfo.title).toBe("loaded-at-768");
    expect(result.results[2]?.pageInfo.title).toBe("loaded-at-390");
  });

  it("emits HORIZONTAL_OVERFLOW when the page is wider than the preset", async () => {
    const result = await generateReference(makeOptions(`${server.baseUrl}/overflow`));

    const codes = result.warnings.map((w) => w.code);
    expect(codes).toContain("HORIZONTAL_OVERFLOW");

    const overflow = result.warnings.find((w) => w.code === "HORIZONTAL_OVERFLOW");
    if (!overflow) throw new Error("expected HORIZONTAL_OVERFLOW warning");

    expect(overflow.data).toMatchObject({
      preset: "desktop",
      requestedWidth: 1440,
    });
  });

  it("records elapsed time per preset", async () => {
    const result = await generateReference(makeOptions(`${server.baseUrl}/simple`));
    const desktop = result.results[0];
    if (!desktop) throw new Error("expected desktop result");
    expect(desktop.elapsedMs).toBeGreaterThan(0);
  });

  it("records PNG dimensions and chunks per preset", async () => {
    const result = await generateReference(makeOptions(`${server.baseUrl}/simple`));
    const desktop = result.results[0];
    if (!desktop) throw new Error("expected desktop result");

    expect(desktop.capturedWidthPx).toBe(1440);
    expect(desktop.capturedHeightPx).toBeGreaterThanOrEqual(desktop.pageInfo.documentHeight - 2);

    expect(desktop.chunks.length).toBeGreaterThanOrEqual(1);
    const first = desktop.chunks[0];
    if (!first) throw new Error("expected at least one chunk");
    expect(first.widthPx).toBe(1440);
    expect(first.heightPx).toBeGreaterThan(0);
  });

  it("attaches warnings to the preset that emitted them", async () => {
    const result = await generateReference(
      makeOptions(`${server.baseUrl}/overflow`, ["desktop", "tablet", "mobile"]),
    );

    for (const r of result.results) {
      const codes = r.warnings.map((w) => w.code);
      expect(codes).toContain("HORIZONTAL_OVERFLOW");
    }
  });

  it("emits HEIGHT_CHANGED_DURING_CAPTURE when the re-measurement differs", async () => {
    shared.extraHeightCss = 100;

    try {
      const result = await generateReference(makeOptions(`${server.baseUrl}/simple`, ["desktop"]));

      const desktop = result.results[0];
      if (!desktop) throw new Error("expected desktop result");

      const codes = desktop.warnings.map((w) => w.code);
      expect(codes).toContain("HEIGHT_CHANGED_DURING_CAPTURE");

      const hw = desktop.warnings.find((w) => w.code === "HEIGHT_CHANGED_DURING_CAPTURE");
      if (!hw) throw new Error("expected HEIGHT_CHANGED_DURING_CAPTURE warning");
      expect(hw.data.deltaCss).toBe(100);
    } finally {
      shared.extraHeightCss = 0;
    }
  });
});

describe("generateReference — errors", () => {
  it("propagates NAVIGATION_FAILED on HTTP 404", async () => {
    await expect(
      generateReference(makeOptions(`${server.baseUrl}/does-not-exist`)),
    ).rejects.toMatchObject({ code: "NAVIGATION_FAILED" });
  });

  it("propagates NAVIGATION_FAILED on non-HTML content", async () => {
    await expect(
      generateReference(makeOptions(`${server.baseUrl}/img/tiny.png`)),
    ).rejects.toMatchObject({ code: "NAVIGATION_FAILED" });
  });

  it("emits VERTICAL_REMAINDER_OMITTED for mobile with a small remainder", async () => {
    const result = await generateReference(makeOptions(`${server.baseUrl}/remainder`, ["mobile"]));

    const mobile = result.results[0];
    if (!mobile) throw new Error("expected mobile result");

    const codes = mobile.warnings.map((w) => w.code);
    expect(codes).toContain("VERTICAL_REMAINDER_OMITTED");
    expect(mobile.omittedDevicePx).toBeGreaterThan(0);
  });
});
