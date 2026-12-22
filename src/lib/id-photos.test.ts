import { describe, expect, it } from "vitest";
import {
  daysLeft,
  downloadName,
  formatPhone,
  idPhotoCaption,
  isDue,
  keepUntilDay,
} from "./id-photos";

describe("keepUntilDay", () => {
  it("lands on the same day of a later month", () => {
    expect(keepUntilDay("2026-12-20", 12)).toBe("2027-12-20");
    expect(keepUntilDay("2026-12-20", 3)).toBe("2027-03-20");
  });
  it("uses the last day of a shorter month", () => {
    expect(keepUntilDay("2026-11-30", 3)).toBe("2027-02-28");
    expect(keepUntilDay("2027-11-30", 3)).toBe("2028-02-29");
    expect(keepUntilDay("2028-02-29", 12)).toBe("2029-02-28");
  });
});

describe("due dates", () => {
  it("counts days both ways", () => {
    expect(daysLeft("2027-12-20", "2026-12-20")).toBe(365);
    expect(daysLeft("2026-12-08", "2026-12-20")).toBe(-12);
  });
  it("is due from the day after, in Taipei time", () => {
    // 15:59Z is still 12/20 in Taipei; 16:00Z is 12/21
    expect(isDue("2026-12-20", new Date("2026-12-20T15:59:00Z"))).toBe(false);
    expect(isDue("2026-12-20", new Date("2026-12-20T16:00:00Z"))).toBe(true);
  });
});

describe("wording", () => {
  it("titles 其他 with its note", () => {
    expect(idPhotoCaption({ size: "2in-big", note: "護照用" })).toEqual({
      title: "大頭兩吋",
      note: "護照用",
    });
    expect(idPhotoCaption({ size: "other", note: "居留證" })).toEqual({
      title: "居留證",
      note: null,
    });
    expect(idPhotoCaption({ size: "other", note: null }).title).toBe("證件照");
  });
  it("keeps download names safe for a file system", () => {
    expect(downloadName("王小明", { size: "1in", note: null })).toBe(
      "王小明_一吋.jpg",
    );
    expect(downloadName("A/B", { size: "other", note: 'x:"y"' })).toBe(
      "A_B_x__y_.jpg",
    );
  });
  it("formats phones", () => {
    expect(formatPhone("0912345678")).toBe("0912-345-678");
  });
});
