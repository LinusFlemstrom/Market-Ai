import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import { installWay } from "@/features/install/install-state";
import { api } from "@/lib/api";

const PUBLIC = path.resolve(__dirname, "../public");
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36";

describe("the installable app", () => {
  it("has every icon the manifest promises, in the size it promises", () => {
    const { icons = [], display, start_url } = manifest();
    expect({ display, start_url }).toEqual({ display: "standalone", start_url: "/" });
    expect(icons.map((icon) => icon.purpose)).toContain("maskable");
    for (const icon of icons) {
      const png = readFileSync(path.join(PUBLIC, icon.src));
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
    }
  });

  it("has the offline page that the service worker stores", () => {
    const page = /OFFLINE = "(.+?)"/.exec(readFileSync(path.join(PUBLIC, "sw.js"), "utf8"))?.[1];
    expect(existsSync(path.join(PUBLIC, page!))).toBe(true);
  });

  it.each([
    ["an iPhone", { userAgent: IPHONE, maxTouchPoints: 5 }, "manual"],
    ["an iPad, which calls itself a Mac", { userAgent: MAC, maxTouchPoints: 5 }, "manual"],
    ["a Mac", { userAgent: MAC, maxTouchPoints: 0 }, null],
    ["Android before the browser offers it", { userAgent: ANDROID, maxTouchPoints: 5 }, null],
    ["Android when the browser offers it", { userAgent: ANDROID, maxTouchPoints: 5, canPrompt: true }, "button"],
    ["the installed app", { userAgent: IPHONE, maxTouchPoints: 5, installed: true }, null],
  ])("offers the right way to install on %s", (_, device, expected) => {
    expect(installWay({ installed: false, canPrompt: false, ...device })).toBe(expected);
  });
});

describe("API calls", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("go to the address the page came from, so they also work on a phone", async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError("failed"));
    vi.stubGlobal("fetch", fetch);
    await expect(api.product("a b")).rejects.toMatchObject({ code: "offline" });
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/v1/products/a%20b");
    expect(api.scanPhotoUrl("x")).toBe("/api/v1/products/x/image");
  });

  it("say that the server is off when only the website answers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Internal Server Error", { status: 500 })));
    await expect(api.health()).rejects.toMatchObject({ code: "offline" });
  });
});
