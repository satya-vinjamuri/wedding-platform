import { describe, expect, it } from "vitest";
import { formatRsvpDate, rsvpClosed, rsvpClosesAt } from "@/lib/rsvpTypes";

// Same rule as deadlineState() in backend/routes/rsvpPeople.js.
describe("RSVP deadline", () => {
    it("closes at the end of the deadline day in the last time zone (UTC-12)", () => {
        expect(rsvpClosesAt("2027-05-01")?.toISOString()).toBe("2027-05-02T11:59:59.000Z");
        expect(rsvpClosesAt("soon")).toBeNull();
        expect(rsvpClosesAt("")).toBeNull();
    });

    it("is closed only after that, and only with the lock on", () => {
        const on = { lockAtDeadline: true };
        expect(rsvpClosed("2027-05-01", on, new Date("2027-05-02T11:59:00Z"))).toBe(false);
        expect(rsvpClosed("2027-05-01", on, new Date("2027-05-02T12:00:30Z"))).toBe(true);
        expect(rsvpClosed("2027-05-01", { lockAtDeadline: false }, new Date("2028-01-01T00:00:00Z"))).toBe(false);
        expect(rsvpClosed("2027-05-01", undefined, new Date("2028-01-01T00:00:00Z"))).toBe(true); // the lock is on by default
        expect(rsvpClosed("", on, new Date("2028-01-01T00:00:00Z"))).toBe(false);
    });

    it("says the date as people do", () => {
        expect(formatRsvpDate("2027-06-01")).toBe("June 1, 2027");
    });
});
