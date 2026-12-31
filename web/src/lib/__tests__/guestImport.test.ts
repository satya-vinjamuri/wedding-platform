import { describe, expect, it } from "vitest";
import { buildInvitations, guessColumns, parseCSVRows, splitNames, templateRows, type ColumnRole } from "@/lib/guestImport";

const events = [
    { id: "e1", name: "Ceremony" },
    { id: "e2", name: "Welcome Dinner" },
];

describe("parseCSVRows", () => {
    it("handles quotes, commas and line breaks inside fields, CRLF and Excel's BOM", () => {
        const text = '\uFEFFName,Note\r\n"Rivera, Jordan","said ""hi""\nthen left"\r\n\r\nSam,ok\n';
        expect(parseCSVRows(text)).toEqual([
            ["Name", "Note"],
            ["Rivera, Jordan", 'said "hi"\nthen left'],
            ["Sam", "ok"],
        ]);
    });
    it("reads tab-separated text and drops blank rows", () => {
        expect(parseCSVRows("a\tb\n\t\nc\td", "\t")).toEqual([
            ["a", "b"],
            ["c", "d"],
        ]);
    });
});

describe("splitNames", () => {
    it("shares a last name across a couple", () => {
        expect(splitNames("Jordan & Sam Rivera")).toEqual(["Jordan Rivera", "Sam Rivera"]);
    });
    it("splits a list with commas and 'and'", () => {
        expect(splitNames("Ann Smith, Bob Jones and Kim Lee")).toEqual(["Ann Smith", "Bob Jones", "Kim Lee"]);
    });
    it("keeps a single name and gives nothing for an empty cell", () => {
        expect(splitNames("Taylor Kim")).toEqual(["Taylor Kim"]);
        expect(splitNames("")).toEqual([]);
    });
});

describe("guessColumns", () => {
    it("matches headings, including event columns", () => {
        const headers = ["First name", "Surname", "E-mail", "Cell", "Plus one", "Ceremony"];
        const rows = [["Ann", "Lee", "ann@example.com", "555-010-0001", "yes", "x"]];
        expect(guessColumns(headers, rows, events)).toEqual(["first", "last", "email", "phone", "plusOnes", "event:e1"]);
    });
    it("reads contents when headings mean nothing", () => {
        const headers = ["A", "B", "C"];
        const rows = [
            ["Ann Lee", "ann@example.com", "(555) 010-0001"],
            ["Bo Kim", "bo@example.com", "555 010 0002"],
        ];
        expect(guessColumns(headers, rows, events)).toEqual(["name", "email", "phone"]);
    });
    it("treats a 'Guests' column of names as names, not a head count", () => {
        const rows = [["Jordan & Sam Rivera"], ["Taylor Kim"]];
        expect(guessColumns(["Guests"], rows, events)).toEqual(["members"]);
        expect(guessColumns(["Guests"], [["2"], ["1"]], events)).toEqual(["partySize"]);
    });
    it("gives each role to one column only", () => {
        expect(guessColumns(["Name", "Full name"], [["A B", "C D"]], events)).toEqual(["name", "ignore"]);
    });
});

describe("buildInvitations", () => {
    it("groups rows by household and collects events marked in any row", () => {
        const roles: ColumnRole[] = ["household", "first", "last", "email", "event:e1", "event:e2"];
        const rows = [
            ["The Riveras", "Jordan", "Rivera", "jordan@example.com", "x", ""],
            ["the riveras", "Sam", "Rivera", "", "", "yes"],
            ["", "Taylor", "Kim", "", "", ""],
        ];
        expect(buildInvitations(rows, roles, events)).toEqual([
            { name: "The Riveras", members: ["Jordan Rivera", "Sam Rivera"], plusOnes: 0, phone: "", email: "jordan@example.com", invitedEvents: ["e1", "e2"] },
            { name: "Taylor Kim", members: ["Taylor Kim"], plusOnes: 0, phone: "", email: "", invitedEvents: ["e1", "e2"] },
        ]);
    });
    it("turns a party size larger than the names into plus-ones, capped at 20", () => {
        const out = buildInvitations([["Ann Lee", "3"], ["Bo Kim", "99"]], ["name", "partySize"], events);
        expect(out.map((i) => i.plusOnes)).toEqual([2, 20]);
    });
    it("reads an events list by name or id, and ignores unknown events", () => {
        const out = buildInvitations([["Ann Lee", "welcome dinner | Brunch"]], ["name", "events"], events);
        expect(out[0].invitedEvents).toEqual(["e2"]);
    });
    it("skips rows with no name", () => {
        expect(buildInvitations([["", "ann@example.com"]], ["name", "email"], events)).toEqual([]);
    });
});

describe("templateRows", () => {
    it("is a sheet the importer reads back as two invitations", () => {
        const [headers, ...rows] = templateRows(events);
        const roles = guessColumns(headers, rows, events);
        const out = buildInvitations(rows, roles, events);
        expect(out.map((i) => [i.name, i.members.length, i.plusOnes])).toEqual([
            ["The Riveras", 2, 0],
            ["Taylor Kim", 1, 1],
        ]);
        expect(out[1].invitedEvents).toEqual(["e1"]);
    });
});
