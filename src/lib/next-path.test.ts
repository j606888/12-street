import { describe, expect, it } from "vitest";
import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("keeps paths on this site", () => {
    expect(safeNextPath("/admin/id-photos")).toBe("/admin/id-photos");
    expect(safeNextPath("/orders/mine?page=2#top")).toBe(
      "/orders/mine?page=2#top",
    );
  });

  it("falls back to / for anything else", () => {
    for (const next of [
      undefined,
      ["/a", "/b"],
      "",
      "order",
      "https://evil.com",
      "//evil.com",
      "/\\evil.com",
      "/\t/evil.com",
    ])
      expect(safeNextPath(next)).toBe("/");
  });
});
