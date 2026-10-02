import { expect, test } from "bun:test";
import { dateTime } from "./format";

test("waktu timeline menerima ISO UTC dan timestamp D1", () => {
  expect(dateTime("2026-10-02T07:28:00.000Z")).toContain("15.28");
  expect(dateTime("2026-10-02 07:28:00")).toContain("15.28");
  expect(dateTime("invalid")).toBe("invalid");
});
