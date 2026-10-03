import { expect, test } from "bun:test";
import { dateOnly, dateTime, parseDateOnly, receivedAt } from "./format";

test("waktu timeline menerima ISO UTC dan timestamp D1", () => {
  expect(dateTime("2026-10-02T07:28:00.000Z")).toContain("15.28");
  expect(dateTime("2026-10-02 07:28:00")).toContain("15.28");
  expect(dateTime("2026-10-02T07:28:00.000Z")).toStartWith("02/10/2026");
  expect(dateTime("invalid")).toBe("invalid");
});

test("tanggal kalender tampil dd/mm/yyyy", () => {
  expect(dateOnly("2026-10-02")).toBe("02/10/2026");
  expect(dateOnly("invalid")).toBe("invalid");
  expect(parseDateOnly("02/10/2026")).toBe("2026-10-02");
  expect(parseDateOnly("31/02/2026")).toBe("");
  expect(receivedAt("2026-10-02T18:55")).toBe("02/10/2026 18:55");
});
