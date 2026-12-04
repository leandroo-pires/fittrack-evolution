import { describe, expect, it } from "vitest";
import { extendRest, formatClock, remainingSeconds } from "@/lib/rest-timer";

describe("rest timer", () => {
  it("counts down from the end time", () => {
    expect(remainingSeconds(10_000, 0)).toBe(10);
    expect(remainingSeconds(10_000, 20_000)).toBe(0);
  });
  it("+15s adds fifteen seconds to the countdown", () => {
    expect(remainingSeconds(extendRest(30_000, 0, 15), 0)).toBe(45);
  });
  it("+15s after time is up restarts from now", () => {
    expect(remainingSeconds(extendRest(1_000, 5_000, 15), 5_000)).toBe(15);
  });
  it("formats the session clock", () => {
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(3725)).toBe("1:02:05");
  });
});
