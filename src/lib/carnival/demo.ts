import type { Grid } from "./model";

/**
 * Made-up carnival for previewing the site (/?demo=1). Built as sheet tabs, so
 * the sample goes through the same parser as the real sheet. No real players.
 */
export const FIXTURE_HEADER = ["Match No", "Event", "Round", "House 1", "Pair 1", "House 2", "Pair 2", "Score 1", "Score 2", "Court", "Time", "Winner", "Status"];

const W = "Wolves of Mars";
const G = "The Goal Diggers";
const S = "Sense Savage Strikers";
const K = "Super Kings";
const MEN = ["Arun Pillai & Dev Malhotra", "Farhan Qureshi & Nikhil Bose", "Imran Shaikh & Joel Mathew", "Karan Vohra & Manoj Iyer", "Neel Chopra & Omkar Jadhav", "Pranav Hegde & Rishi Anand", "Sahil Bhatt & Tarun Nair", "Uday Shetty & Vivek Menon"];
const WOMEN = ["Anita Rao & Bhavna Joshi", "Charu Sethi & Divya Kamat", "Esha Kulkarni & Fiona Dsouza", "Gauri Naik & Hema Suresh"];
const MIXED = ["Arun Pillai & Anita Rao", "Farhan Qureshi & Charu Sethi", "Imran Shaikh & Esha Kulkarni", "Karan Vohra & Gauri Naik", "Neel Chopra & Bhavna Joshi", "Pranav Hegde & Divya Kamat", "Sahil Bhatt & Fiona Dsouza", "Uday Shetty & Hema Suresh"];
const HOUSE = [W, G, S, K, G, W, K, S];

/** [score 1, score 2, status]; a missing result is an upcoming match. */
type Result = [string, string, string?];

function draw(event: string, first: number, pairs: string[], results: Result[], courts: string[], start: number, step: number): Grid {
  const rows: Grid = [];
  let no = first;
  const add = (round: string, a: [string, string], b: [string, string]) => {
    const i = no - first;
    const r = results[i];
    const t = start + Math.floor(i / courts.length) * step;
    const time = `${((Math.floor(t / 60) + 11) % 12) + 1}:${String(t % 60).padStart(2, "0")} ${t >= 720 ? "PM" : "AM"}`;
    rows.push([String(no), event, round, ...a, ...b, r?.[0] ?? "", r?.[1] ?? "", courts[i % courts.length]!, time, "", r?.[2] ?? (r ? "Completed" : "Upcoming")]);
    return no++;
  };
  const name = (n: number) => (n === 8 ? "Quarter-final" : "Semi-final");
  let sides = pairs.map((p, i): [string, string] => [HOUSE[i]!, p]);
  while (sides.length > 2) {
    const round: number[] = [];
    for (let i = 0; i < sides.length; i += 2) round.push(add(name(sides.length), sides[i]!, sides[i + 1]!));
    if (sides.length === 4) add("Third place", ["", `Loser Match ${round[0]}`], ["", `Loser Match ${round[1]}`]);
    sides = round.map((n): [string, string] => ["", `Winner Match ${n}`]);
  }
  add("Final", sides[0]!, sides[1]!);
  return rows;
}

export function demoTabs(): Record<string, Grid> {
  const courts = (n: number, word = "Court") => Array.from({ length: n }, (_, i) => `${word} ${i + 1}`);
  return {
    "Cricket Fixtures": [
      FIXTURE_HEADER,
      ...draw("Cricket", 1, ["", "", "", ""], [["61/4", "54/6"], ["48/7", "49/3"], ["38/2", "", "Live"]], ["Turf"], 570, 60),
    ],
    "Badminton Fixtures": [
      FIXTURE_HEADER,
      ...draw("Men's Doubles", 1, MEN, [["21", "15"], ["18", "21"], ["21", "19"], ["12", "21"], ["21", "17"], ["22", "24"], ["21", "16"], ["19", "21"]], courts(2), 570, 20),
      ...draw("Women's Doubles", 9, WOMEN, [["21", "11"], ["14", "21"], ["21", "18"], ["21", "19"]], courts(2), 660, 20),
      ...draw("Mixed Doubles", 13, MIXED, [["21", "13"], ["21", "18"], ["16", "21"], ["14", "11", "Live"]], courts(2), 720, 20),
    ],
    "Table Tennis Fixtures": [
      FIXTURE_HEADER,
      ...draw("Men's Doubles", 1, MEN, [["11, 8, 11", "7, 11, 9"], ["11, 11", "6, 8"], ["5, 9", "11, 11"], ["11, 7, 8", "9, 11, 11"], ["11, 6", "8, 11", "Live"]], courts(2, "Table"), 600, 20),
      ...draw("Women's Doubles", 9, WOMEN, [["11, 11", "4, 9"], ["9, 11, 11", "11, 6, 8"], ["11, 11", "8, 7"], ["8, 11, 9", "11, 5, 11"]], courts(2, "Table"), 700, 20),
      ...draw("Mixed Doubles", 13, MIXED, [], courts(2, "Table"), 840, 20),
    ],
    "Pickleball Fixtures": [
      FIXTURE_HEADER,
      ...draw("Men's Doubles", 1, MEN, [["11", "6"], ["9", "11"], ["11", "7"]], courts(2), 780, 15),
      ...draw("Women's Doubles", 9, WOMEN, [], courts(2), 870, 15),
    ],
    PICKLEBALL: [
      ["Team Name", "Player 1 Name", "Player 1 Phone Number", "Player 2 Name", "Player 2 Phone Number", "Type"],
      ...MIXED.map((p, i) => [HOUSE[i]!, p.split(" & ")[0]!, "", p.split(" & ")[1]!, "", "Mixed Doubles"]),
    ],
  };
}
