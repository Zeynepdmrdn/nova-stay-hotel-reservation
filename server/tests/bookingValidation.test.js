const { parseBookingDate, validGuestCount, validateStay } = require("../lib/bookingValidation");

describe("Reservation validation security rules", () => {
  beforeAll(() => { jest.useFakeTimers().setSystemTime(new Date("2026-12-01T12:00:00Z")); });
  afterAll(() => { jest.useRealTimers(); });

  test("rejects impossible calendar dates", () => {
    expect(parseBookingDate("2026-02-30")).toBeNull();
    expect(parseBookingDate("not-a-date")).toBeNull();
  });

  test("rejects a check-in in the past", () => {
    expect(validateStay("2026-11-30", "2026-12-03")).toBeNull();
  });

  test("rejects same-day checkout", () => {
    expect(validateStay("2026-12-10", "2026-12-10")).toBeNull();
  });

  test("rejects stays longer than 365 nights", () => {
    expect(validateStay("2026-12-10", "2027-12-11")).toBeNull();
  });

  test("allows a valid short stay", () => {
    expect(validateStay("2026-12-10", "2026-12-12").nights).toBe(2);
  });

  test("requires explicit integer guest count from 1 to 20", () => {
    for (const value of [undefined, null, "", 0, -1, 21, 1.5, true, "abc"]) {
      expect(validGuestCount(value)).toBe(false);
    }
    expect(validGuestCount("2")).toBe(true);
    expect(validGuestCount(4)).toBe(true);
  });
});
