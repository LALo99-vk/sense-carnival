import { describe, expect, it } from "vitest";
import { FIXTURE_HEADER, demoTabs } from "./demo";
import { buildCarnival, findHouse, podiumOf, searchMatches, standingsOf, type Grid } from "./model";

const row = (o: Record<string, string>) => FIXTURE_HEADER.map((h) => o[h] ?? "");
const build = (title: string, rows: Record<string, string>[], extra: Record<string, Grid> = {}) =>
  buildCarnival({ [title]: [["Notes row"], FIXTURE_HEADER, ...rows.map(row)], ...extra }, 0);
const pair = (no: string, round: string, a: string, b: string, more: Record<string, string> = {}) => ({
  "Match No": no, Event: "Men's Doubles", Round: round, "Pair 1": a, "Pair 2": b, ...more,
});

describe("houses", () => {
  it("reads every spelling in the organisers' files", () => {
    expect(["Super kings", "SUN STRIKERS", "Goal Diggers", "Sense Savage Strikers", "Wolves of Mars"].map(findHouse)).toEqual(
      ["kings", "kings", "diggers", "strikers", "wolves"],
    );
    expect(["Wolves", "Diggers", "Strikers", "Kings"].map(findHouse)).toEqual(["wolves", "diggers", "strikers", "kings"]);
  });
});

describe("cricket", () => {
  const four = [
    { "Match No": "1", Round: "Semi-final", "House 1": "Wolves of Mars", "House 2": "Super Kings", "Score 1": "61/4", "Score 2": "54/6", Status: "Completed" },
    { "Match No": "2", Round: "Semi-final", "House 1": "Goal Diggers", "House 2": "Sense Savage Strikers", "Score 1": "50/3", "Score 2": "50/5", Winner: "Sense Savage Strikers", Status: "Completed" },
    { "Match No": "3", Round: "Third place", "House 1": "Loser Match 1", "House 2": "Loser Match 2", "Score 1": "9/0", "Score 2": "40/2", Status: "Completed" },
    { "Match No": "4", Round: "Final", "House 1": "Winner Match 1", "House 2": "Winner Match 2", "Score 1": "100/2", "Score 2": "99/2", Status: "Completed" },
  ];
  it("compares runs as numbers, takes a Super Over winner from the Winner column, and gives 25/15/10", () => {
    const data = build("Cricket Fixtures", four);
    const p = podiumOf(data, "cricket");
    expect([p.gold?.house, p.silver?.house, p.bronze?.house]).toEqual(["wolves", "strikers", "diggers"]);
    expect(standingsOf(data).map((r) => [r.house.id, r.points, r.rank])).toEqual([["wolves", 25, 1], ["strikers", 15, 2], ["diggers", 10, 3], ["kings", 0, 4]]);
  });
  it("gives no medal for a tie without a winner, or while live", () => {
    const tied = four.map((r) => (r["Match No"] === "4" ? { ...r, "Score 2": "100/5" } : r));
    expect(podiumOf(build("Cricket", tied), "cricket").gold).toBeUndefined();
    const live = four.map((r) => (r["Match No"] === "4" ? { ...r, Status: "Live" } : r));
    expect(podiumOf(build("Cricket", live), "cricket").gold).toBeUndefined();
  });
});

describe("a winner typed in a later round", () => {
  const semis = [
    { "Match No": "1", Round: "Semi-final", "House 1": "Wolves of Mars", "House 2": "Super Kings", Winner: "Super Kings" },
    { "Match No": "2", Round: "Semi-final", "House 1": "Goal Diggers", "House 2": "Sense Savage Strikers", Winner: "Goal Diggers" },
  ];
  const final = (more: Record<string, string>) =>
    podiumOf(build("Cricket", [...semis, { "Match No": "4", Round: "Final", "House 1": "Winner Match 1", "House 2": "Winner Match 2", ...more }]), "cricket").gold?.house;
  it("counts by house name after a tie, and as the slot text from the dropdown", () => {
    expect(final({ "Score 1": "50/2", "Score 2": "50/4", Winner: "The Goal Diggers", Status: "Completed" })).toBe("diggers");
    expect(final({ Winner: "Winner Match 1" })).toBe("kings");
  });
  it("beats the score, and a typo falls back to the score", () => {
    expect(final({ "Score 1": "50/2", "Score 2": "40/4", Winner: "Goal Diggers", Status: "Completed" })).toBe("diggers");
    expect(final({ "Score 1": "50/2", "Score 2": "40/4", Winner: "???", Status: "Completed" })).toBe("kings");
  });
});

describe("doubles", () => {
  it("takes the final scores without anyone touching Status", () => {
    const read = (title: string, s1: string, s2: string, status = "Upcoming") => {
      const m = build(title, [pair("1", "Semi-final", "A One & B Two", "C Three & D Four", { "Score 1": s1, "Score 2": s2, Status: status })]).matches[0]!;
      return [m.status, m.winner];
    };
    expect(read("Badminton", "15", "21")).toEqual(["done", 2]);
    expect(read("Table Tennis", "11, 9, 12", "7, 11, 10")).toEqual(["done", 1]);
    expect(read("Pickleball", "11", "")).toEqual(["upcoming", 0]);
    expect(read("Pickleball", "9", "9")).toEqual(["upcoming", 0]);
    expect(read("Badminton", "12", "8", "Live")).toEqual(["live", 0]);
  });
  it("puts numbered rounds to the left of the named ones", () => {
    const data = build("Badminton", [
      pair("1", "Round 1", "A & B", "C & D"), pair("2", "Round 2", "Winner Match 1", "E & F"),
      pair("3", "Quarter-final", "Winner Match 2", "G & H"), pair("4", "Final", "TBD", "TBD"),
    ]);
    expect(data.matches.map((m) => [m.no, m.size, m.round])).toEqual([[1, 32, "Round 1"], [2, 16, "Round 2"], [3, 8, "Quarter-final"], [4, 2, "Final"]]);
  });
  it("sends a bye through, and keeps match numbers separate between sports", () => {
    const data = buildCarnival({
      "Badminton": [FIXTURE_HEADER, row(pair("1", "Semi-final", "A One & B Two", "BYE")), row(pair("2", "Final", "Winner Match 1", "TBD"))],
      "Pickleball": [FIXTURE_HEADER, row(pair("1", "Semi-final", "X Nine & Y Ten", "BYE")), row(pair("2", "Final", "Winner Match 1", "TBD"))],
    }, 0);
    expect(data.matches.filter((m) => m.size === 2).map((m) => m.sides[0].players[0])).toEqual(["A One", "X Nine"]);
  });
  it("takes the event from the tab name when there is no Event column", () => {
    const drop = (r: string[]) => r.filter((_, i) => FIXTURE_HEADER[i] !== "Event");
    const tab = (no: number, a: string): Grid => [
      ["Notes row"], drop(FIXTURE_HEADER),
      drop(row(pair(String(no), "Semi-final", a, "BYE"))), drop(row(pair(String(no + 1), "Final", `Winner Match ${no}`, "TBD"))),
    ];
    const data = buildCarnival({ "Table Tennis Men's Doubles": tab(1, "A One & B Two"), "Table Tennis Women's Doubles": tab(3, "C Three & D Four"), "Table Tennis Mixed Doubles": tab(5, "E Five & F Six") }, 0);
    expect(data.matches.filter((m) => m.size === 2).map((m) => [m.event, m.sides[0].players[0]])).toEqual([
      ["table-tennis-men", "A One"], ["table-tennis-women", "C Three"], ["table-tennis-mixed", "E Five"],
    ]);
  });
  it("two pairs of one house in a final: a name settles it, the house takes both medals", () => {
    const final = (winner: string) => build("Badminton", [pair("1", "Final", "A One & B Two", "C Three & D Four", { "House 1": "Super Kings", "House 2": "Super Kings", Winner: winner })]);
    expect(podiumOf(final("Super Kings"), "badminton-men").gold).toBeUndefined();
    const data = final("C Three & D Four");
    expect(podiumOf(data, "badminton-men").gold?.players).toEqual(["C Three", "D Four"]);
    expect(standingsOf(data)[0]).toMatchObject({ points: 40, gold: 1, silver: 1 });
  });
});

describe("nominations", () => {
  const head = ["Team Name", "Player 1 Name", "Player 1 Phone Number", "Player 2 Name", "Player 2 Phone Number", "Type"];
  const grid: Grid = [
    [...head, "", "", ...head],
    ["Wolves of Mars", "A One", "9800000001", "B Two", "9800000002", "MD", "", "", "Super kings", "C Three", "9800000003", "D Four", "", "Women's Doubles"],
    [], head,
    ["Goal Diggers", "E Five", "9800000004", "F Six", "", "Mixed"], ["Goal Diggers", "", "", "", "", ""],
  ];
  it("reads blocks side by side and stacked, without phone numbers", () => {
    const { entries } = buildCarnival({ BADMINTON: grid }, 0);
    expect(entries.map((e) => [e.event, e.house, e.players.join("+")])).toEqual([
      ["badminton-men", "wolves", "A One+B Two"], ["badminton-women", "kings", "C Three+D Four"], ["badminton-mixed", "diggers", "E Five+F Six"],
    ]);
    expect(JSON.stringify(entries)).not.toMatch(/98000/);
  });
  it("fills in a missing house from the nominations", () => {
    const data = build("Badminton Fixtures", [pair("1", "Final", "A One & B Two", "X & Y")], { BADMINTON: grid });
    expect(data.matches[0]!.sides[0].house).toBe("wolves");
  });
});

it("the Winners tab overrules the draw, one medal at a time", () => {
  const tabs = demoTabs();
  tabs["Winners"] = [["Sport", "Event", "Medal", "House", "Players"], ["Badminton", "Men's Doubles", "Gold", "Super Kings", "P & Q"], ["Badminton", "Men's Doubles", "Silver", "", ""]];
  const before = podiumOf(buildCarnival(demoTabs(), 0), "badminton-men");
  const after = podiumOf(buildCarnival(tabs, 0), "badminton-men");
  expect(after.gold).toEqual({ house: "kings", players: ["P", "Q"] });
  expect(after.silver).toEqual(before.silver);
  expect(after.silver).toBeDefined();
});

it("finds a player across sports", () => {
  const { matches } = buildCarnival(demoTabs(), 0);
  expect(new Set(searchMatches(matches, "arun pil").map((m) => m.event)).size).toBeGreaterThan(3);
});

describe("one cell per side", () => {
  it('reads "Names (House)" with no House columns, and the Winner cell as picked', () => {
    const header = ["Match No", "Round", "Pair 1", "Pair 2", "Score 1", "Score 2", "Court", "Time", "Winner", "Status"];
    const r = (...v: string[]) => v;
    const data = buildCarnival({
      "Badminton Women's Doubles": [["Notes"], header,
        r("1", "Semi-final", "Ashwini Kemshetty & Muskan (Kings)", "N P Pragashri & Mithali Shetty (Diggers)", "21", "15", "", "", "Ashwini Kemshetty & Muskan (Kings)"),
        r("2", "Semi-final", "Rakshitha & Akshita Jaiswal (Strikers)", "Priyal Jain & Prachi Dash (Wolves)", "", "", "", "", "Priyal Jain & Prachi Dash (Wolves)"),
        r("3", "Third place", "N P Pragashri & Mithali Shetty (Diggers)", "Rakshitha & Akshita Jaiswal (Strikers)", "", "", "", "", "Rakshitha & Akshita Jaiswal (Strikers)"),
        r("4", "Final", "Ashwini Kemshetty & Muskan (Kings)", "Winner Match 2", "", "", "", "", ""),
      ],
    }, 0);
    const m1 = data.matches.find((m) => m.no === 1)!;
    expect(m1.sides.map((s) => [s.house, s.players])).toEqual([["kings", ["Ashwini Kemshetty", "Muskan"]], ["diggers", ["N P Pragashri", "Mithali Shetty"]]]);
    expect(m1.winner).toBe(1);
    expect(data.matches.find((m) => m.no === 2)!.winner).toBe(2);
    expect(data.matches.find((m) => m.no === 4)!.sides[1].house).toBe("wolves");
    expect(podiumOf(data, "badminton-women").bronze?.house).toBe("strikers");
  });
});
