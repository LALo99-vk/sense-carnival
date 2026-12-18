/**
 * Sense Sports Carnival 2026: the tournament model.
 *
 * Four houses, four sports, ten knockout events, 25 / 15 / 10 to the house for
 * gold / silver / bronze (organiser's handbook). Everything here is pure: the
 * server reads the sheet, these functions turn the grids into draws, winners
 * and the points table. Medals and points are always worked out from the
 * results; the optional Winners tab is only there to overrule them.
 */

/* ── Houses, sports, events ─────────────────────────────── */

export type HouseId = "wolves" | "diggers" | "strikers" | "kings";
export type House = { id: HouseId; name: string };
export const HOUSES: House[] = [
  { id: "wolves", name: "Wolves of Mars" },
  { id: "diggers", name: "The Goal Diggers" },
  { id: "strikers", name: "Sense Savage Strikers" },
  { id: "kings", name: "Super Kings" },
];
export const houseOf = (id: HouseId) => HOUSES.find((h) => h.id === id)!;

export type SportId = "cricket" | "badminton" | "table-tennis" | "pickleball";
/** `when`: start times from the organiser (WhatsApp, 17 Dec). */
export type Sport = { id: SportId; name: string; format: string; when: string };
export const SPORTS: Sport[] = [
  { id: "cricket", name: "Cricket", format: "8 overs a side", when: "From 7:45 PM" },
  { id: "badminton", name: "Badminton", format: "1 game to 21", when: "3:00 to 5:00 PM" },
  { id: "table-tennis", name: "Table Tennis", format: "Best of 3 to 11", when: "From 5:15 PM" },
  { id: "pickleball", name: "Pickleball", format: "Games to 11, finals to 15", when: "From 5:15 PM" },
];
export const sportOf = (id: SportId) => SPORTS.find((s) => s.id === id)!;

type Category = "team" | "men" | "women" | "mixed";
export type EventMeta = { id: string; sport: SportId; category: Category; name: string; short: string };
const PAIRS: { category: Category; name: string; short: string }[] = [
  { category: "men", name: "Men's Doubles", short: "Men's" },
  { category: "women", name: "Women's Doubles", short: "Women's" },
  { category: "mixed", name: "Mixed Doubles", short: "Mixed" },
];
export const EVENTS: EventMeta[] = SPORTS.flatMap((s): EventMeta[] =>
  s.id === "cricket"
    ? [{ id: "cricket", sport: s.id, category: "team", name: "Cricket", short: "Team" }]
    : PAIRS.map((p) => ({ id: `${s.id}-${p.category}`, sport: s.id, ...p })),
);
export const eventOf = (id: string) => EVENTS.find((e) => e.id === id)!;
export const eventsIn = (sport: SportId) => EVENTS.filter((e) => e.sport === sport);
/** "Badminton Men's Doubles", and plain "Cricket". */
export const fullName = (e: EventMeta) => (e.category === "team" ? e.name : `${sportOf(e.sport).name} ${e.name}`);

export type Medal = "gold" | "silver" | "bronze";
export const MEDALS: Medal[] = ["gold", "silver", "bronze"];
export const POINTS: Record<Medal, number> = { gold: 25, silver: 15, bronze: 10 };

/* ── Reading what people type ───────────────────────────── */

export const norm = (s: string | undefined) =>
  (s ?? "")
    .toLowerCase()
    .replace(/[’`']/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The handbook calls the fourth house "Sun Strikers"; its crest and sheets say Super Kings. */
export function findHouse(raw: string | undefined): HouseId | undefined {
  const s = norm(raw);
  if (/super ?kings?|sun strikers?|^kings?$/.test(s)) return "kings"; // "(Kings)" tag
  if (/wolves|\bmars\b/.test(s)) return "wolves";
  if (/diggers?/.test(s)) return "diggers";
  if (/savage|strikers?/.test(s)) return "strikers";
  return undefined;
}

export function findSport(raw: string | undefined): SportId | undefined {
  const s = norm(raw);
  if (/cricket/.test(s)) return "cricket";
  if (/badminton/.test(s)) return "badminton";
  if (/table ?tennis|\btt\b/.test(s)) return "table-tennis";
  if (/pickle ?ball/.test(s)) return "pickleball";
  return undefined;
}

function findCategory(raw: string | undefined): Category | undefined {
  const s = norm(raw);
  if (/mixed|\bxd\b|\bmxd\b/.test(s)) return "mixed";
  if (/\b(women|womens|ladies|female|wd)\b/.test(s)) return "women";
  if (/\b(men|mens|male|md)\b/.test(s)) return "men";
  return undefined;
}

function findEvent(sport: SportId | undefined, raw: string | undefined): EventMeta | undefined {
  if (!sport) return undefined;
  const category = sport === "cricket" ? "team" : findCategory(raw);
  return EVENTS.find((e) => e.sport === sport && e.category === category);
}

const cleanName = (s: string) => s.replace(/\s+/g, " ").trim();
const splitPlayers = (raw: string) =>
  raw
    .split(/\s*(?:&|\+|\/|,|\band\b)\s*/i)
    .map(cleanName)
    .filter(Boolean);

/** "Winner Match 3", "Loser M3", "TBD": a place in the draw, not a person. */
const isSlot = (raw: string) => /^(tbd|tba|)$|\b(winner|loser)\b|^[wl] ?m? ?\d+$/.test(norm(raw));
const isBye = (raw: string | undefined) => norm(raw) === "bye";

export function parseClock(raw: string | undefined): number | undefined {
  const m = raw?.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm)?/i);
  if (!m) return undefined;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const half = m[3]?.toLowerCase();
  if (half === "pm" && h < 12) h += 12;
  if (half === "am" && h === 12) h = 0;
  // A bare "1:30" at a daytime event is after lunch.
  if (!half && h >= 1 && h <= 6) h += 12;
  return h > 23 || min > 59 ? undefined : h * 60 + min;
}

export function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  return `${((h + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

/* ── Matches ────────────────────────────────────────────── */

export type Side = {
  house?: HouseId | undefined;
  players: string[];
  /** What to print while the side is not known: "Winner of M3", "To be decided", "Bye". */
  label: string;
};
export type Status = "upcoming" | "live" | "done" | "cancelled";
export type Match = {
  id: string;
  /** Match number, unique inside its sport. "Winner Match 3" points at it. */
  no?: number | undefined;
  event: string;
  bronze: boolean;
  round: string;
  /** Places left in the round: 16, 8, 4, 2. */
  size: number;
  minutes?: number | undefined;
  time?: string | undefined;
  court?: string | undefined;
  sides: [Side, Side];
  /** One entry per game, as typed. Cricket has one: "54/3". */
  scores: [string[], string[]];
  winner: 0 | 1 | 2;
  status: Status;
  walkover: boolean;
  /** The Winner cell as typed. Read again once "Winner Match 3" has turned into names. */
  typedWinner?: string | undefined;
};
export type Entry = { event: string; house: HouseId; players: string[] };
export type Override = { event: string; medal: Medal; house: HouseId; players: string[] };
export type Carnival = {
  matches: Match[];
  entries: Entry[];
  overrides: Override[];
  updatedAt: number;
  demo?: boolean;
  error?: string;
};
export type Grid = string[][];

export const isKnown = (s: Side) => s.players.length > 0 || s.house !== undefined;
export const sideText = (s: Side) =>
  s.players.length ? s.players.join(" & ") : s.house ? houseOf(s.house).name : s.label;

const ROUND_NAMES: Record<number, string> = { 2: "Final", 4: "Semi-final", 8: "Quarter-final" };

/** 0 means "a numbered or unnamed round": its size is worked out from the rest of the draw. */
function readRound(raw: string | undefined): { size: number; bronze: boolean } {
  const s = norm(raw);
  if (/3rd|third|bronze/.test(s)) return { size: 2, bronze: true };
  if (/quarter|\bqf ?\d*\b/.test(s)) return { size: 8, bronze: false };
  if (/semi|\bsf ?\d*\b/.test(s)) return { size: 4, bronze: false };
  if (/\bfinals?\b|^f$/.test(s)) return { size: 2, bronze: false };
  const n = Number(s.match(/(?:round of|last|^r) ?(\d+)$/)?.[1]);
  return { size: n >= 8 && (n & (n - 1)) === 0 ? n : 0, bronze: false };
}

/** Which side leads on the scores typed: games won, or runs in cricket. */
function leader(games: [number, number][]): 0 | 1 | 2 {
  let d = 0;
  for (const [a, b] of games) d += Math.sign(a - b);
  return d > 0 ? 1 : d < 0 ? 2 : 0;
}

function readWinner(raw: string | undefined, sides: [Side, Side]): 0 | 1 | 2 {
  const w = norm(raw);
  if (!w) return 0;
  // Picked from the row's own dropdown: exactly what that side's cell says.
  const same = sides.map((s) => norm(s.label) === w);
  if (same[0] !== same[1]) return same[0] ? 1 : 2;
  if (isSlot(w)) return 0;
  if (/^(1|house 1|pair 1|team 1)$/.test(w)) return 1;
  if (/^(2|house 2|pair 2|team 2)$/.test(w)) return 2;
  const named = sides.map((s) => s.players.some((p) => ` ${w} `.includes(` ${norm(p)} `)));
  if (named[0] !== named[1]) return named[0] ? 1 : 2;
  const house = findHouse(raw);
  // Two pairs of one house can meet late in a draw; then only a name settles it.
  if (house && sides[0].house !== sides[1].house) {
    if (sides[0].house === house) return 1;
    if (sides[1].house === house) return 2;
  }
  return 0;
}

const column = (header: string[], names: string[]) => {
  for (const n of names) {
    const i = header.indexOf(n);
    if (i >= 0) return i;
  }
  return -1;
};
const SIDE_A = ["pair 1", "players 1", "team 1", "side 1", "house 1"];

/**
 * A fixtures tab, one row per match:
 *   Match No | Event | Round | House 1 | Pair 1 | House 2 | Pair 2 |
 *   Score 1 | Score 2 | Court | Time | Winner | Status
 * The sport comes from the tab name. Later rounds say "Winner Match 3".
 * Scores take one number per game: "11, 9, 11" against "8, 11, 6"; cricket takes "54/3".
 */
export function parseFixtures(title: string, grid: Grid, entries: Entry[] = []): Match[] {
  const sport = findSport(title);
  const top = grid.findIndex((row) => row.some((c) => SIDE_A.includes(norm(c))));
  if (!sport || top < 0) return [];
  const header = grid[top]!.map(norm);
  const c = {
    no: column(header, ["match no", "match", "match number", "no"]),
    event: column(header, ["event", "category", "type", "draw"]),
    round: column(header, ["round", "stage"]),
    house: [column(header, ["house 1"]), column(header, ["house 2"])],
    pair: [
      column(header, ["pair 1", "players 1", "team 1", "side 1"]),
      column(header, ["pair 2", "players 2", "team 2", "side 2"]),
    ],
    score: [column(header, ["score 1"]), column(header, ["score 2"])],
    court: column(header, ["court", "table", "turf", "court table", "venue"]),
    time: column(header, ["time", "start time"]),
    winner: column(header, ["winner"]),
    status: column(header, ["status"]),
  };
  const houseByPlayer = new Map(entries.flatMap((e) => e.players.map((p) => [norm(p), e.house] as const)));

  const out: (Match & { roundRaw: string })[] = [];
  let last: EventMeta | undefined;
  for (const [index, row] of grid.slice(top + 1).entries()) {
    const get = (i: number) => (i >= 0 ? row[i]?.trim() || undefined : undefined);
    const typed = [0, 1].map((i) => ({ house: get(c.house[i]!), pair: get(c.pair[i]!) }));
    const event = findEvent(sport, get(c.event) ?? title) ?? (get(c.event) ? undefined : last);
    if (!event || typed.every((t) => !t.house && !t.pair)) continue;
    last = event;

    const sides = typed.map(({ house, pair: cell }): Side => {
      // One cell per side, Bright style: "Diwaker Singh & Anup Prasanna (Wolves)". The bracket is the house.
      const tag = cell?.match(/\s*\(([^)]*)\)\s*$/);
      const tagged = tag ? findHouse(tag[1]) : undefined;
      const pair = tagged ? cell!.slice(0, tag!.index).trim() || undefined : cell;
      house ??= tagged && houseOf(tagged).name;
      const raw = pair ?? house ?? "";
      if (isBye(raw)) return { players: [], label: "Bye" };
      if (isSlot(raw)) return { players: [], label: cleanName(raw) || "To be decided", house: findHouse(house) };
      const asHouse = findHouse(raw);
      // "Wolves of Mars" in the pair column is the house itself, not a player.
      const isJustHouse = asHouse !== undefined && !/&|\+|,|\//.test(raw);
      const players = !pair || isJustHouse ? [] : splitPlayers(pair);
      return {
        players,
        house: findHouse(house) ?? (isJustHouse ? asHouse : houseByPlayer.get(norm(players[0]))),
        label: cleanName(raw),
      };
    }) as [Side, Side];

    const readScore = (raw: string | undefined) =>
      !raw ? [] : sport === "cricket" ? [raw] : (raw.match(/\d+/g) ?? []);
    const scores: [string[], string[]] = [readScore(get(c.score[0]!)), readScore(get(c.score[1]!))];
    const games = scores[0]
      .slice(0, scores[1].length)
      .map((v, i) => [parseInt(v, 10) || 0, parseInt(scores[1][i]!, 10) || 0] as [number, number]);

    const { size, bronze } = readRound(get(c.round));
    const word = norm(get(c.status));
    const walked = /walk ?over|^w ?o$|retired|forfeit/.test(word);
    const cancelled = /cancel/.test(word);
    const live = /live|playing|in progress|on court/.test(word);
    const byes = sides.map((s) => s.label === "Bye");

    let winner = cancelled ? 0 : readWinner(get(c.winner), sides);
    const bye = byes[0] !== byes[1];
    if (!winner && bye) winner = byes[0] ? 2 : 1;
    // Nobody has to keep Status up to date: once both scores are in, the higher side has won.
    if (!winner && !live && !cancelled) winner = leader(games);

    const no = Number(get(c.no)?.match(/\d+/)?.[0]);
    const time = get(c.time);
    out.push({
      id: `${sport}-${Number.isFinite(no) && no > 0 ? no : `r${index}`}`,
      no: Number.isFinite(no) && no > 0 ? no : undefined,
      event: event.id,
      bronze,
      round: bronze ? "Third place" : (ROUND_NAMES[size] ?? (size ? `Round of ${size}` : (get(c.round) ?? "Round 1"))),
      roundRaw: norm(get(c.round)),
      size,
      minutes: parseClock(time),
      time,
      court: get(c.court),
      sides,
      scores,
      winner,
      status: cancelled ? "cancelled" : winner ? "done" : live ? "live" : "upcoming",
      typedWinner: cancelled ? undefined : get(c.winner),
      walkover: winner !== 0 && (walked || bye || (!games.length && sport !== "cricket")),
    });
  }

  // "Round 1", "Round 2": size them back from the named rounds, so they sit left of the quarter-finals.
  for (const event of eventsIn(sport)) {
    const list = out.filter((m) => m.event === event.id);
    let size = Math.max(1, ...list.map((m) => m.size));
    const loose = [...new Set(list.filter((m) => !m.size).map((m) => m.roundRaw))];
    loose.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const name of loose) {
      size *= 2;
      for (const m of list) if (!m.size && m.roundRaw === name) m.size = size;
    }
  }
  return out.map(({ roundRaw: _, ...m }) => m);
}

/** The match a slot points at: "Winner Match 3" → { wins: true, no: 3 }. */
export function slotRef(label: string): { wins: boolean; no: number } | undefined {
  const s = norm(label);
  const m = s.match(/\b(winner|loser)\b\D*(\d+)/) ?? s.match(/^(w|l) ?m? ?(\d+)$/);
  return m ? { wins: m[1]!.startsWith("w"), no: Number(m[2]) } : undefined;
}

/** Fill "Winner Match 3" with the actual side as soon as match 3 is decided. */
export function resolveMatches(matches: Match[]): Match[] {
  const key = (event: string, no: number) => `${eventOf(event).sport}:${no}`;
  const byNo = new Map(matches.flatMap((m) => (m.no ? [[key(m.event, m.no), m] as const] : [])));
  const done = new Map<string, Match>();
  const resolve = (m: Match, depth = 0): Match => {
    const hit = done.get(m.id);
    if (hit || depth > 10) return hit ?? m;
    const sides = m.sides.map((s): Side => {
      if (s.players.length) return s;
      const ref = slotRef(s.label);
      if (!ref) return s;
      const waiting: Side = { players: [], label: `${ref.wins ? "Winner" : "Loser"} of M${ref.no}` };
      const src = byNo.get(key(m.event, ref.no));
      if (!src || src.id === m.id) return waiting;
      const from = resolve(src, depth + 1);
      if (!from.winner) return waiting;
      const side = from.sides[(from.winner === 1) === ref.wins ? 0 : 1];
      return isKnown(side) ? { ...side, label: waiting.label } : waiting;
    }) as [Side, Side];
    const typed = m.typedWinner ? readWinner(m.typedWinner, sides) : 0;
    const out: Match = typed && typed !== m.winner ? { ...m, sides, winner: typed, status: "done" } : { ...m, sides };
    done.set(m.id, out);
    return out;
  };
  return sortMatches(matches.map((m) => resolve(m)));
}

export const sortMatches = (matches: Match[]) =>
  [...matches].sort((a, b) => (a.minutes ?? 9999) - (b.minutes ?? 9999) || (a.no ?? 9999) - (b.no ?? 9999));

/* ── Nominations: who each house has entered ────────────── */

/**
 * The captains' nominations sheet: one tab per sport, house blocks side by side
 * and stacked, each headed "Team Name | Player 1 Name | … | Type". Only names
 * are kept; phone numbers are dropped here and never leave the server.
 */
export function parseNominations(title: string, grid: Grid): Entry[] {
  const sport = findSport(title);
  if (!sport) return [];
  const entries: Entry[] = [];
  let blocks: { team: number; p1: number; p2: number; type: number }[] = [];
  for (const row of grid) {
    const header = row.map(norm);
    if (header.includes("team name")) {
      const starts = header.flatMap((h, i) => (h === "team name" ? [i] : []));
      blocks = starts.map((team, n) => {
        const end = starts[n + 1] ?? header.length;
        const at = (...names: string[]) => header.findIndex((h, i) => i > team && i < end && names.includes(h));
        return { team, p1: at("player 1 name", "player name"), p2: at("player 2 name"), type: at("type", "event") };
      });
      continue;
    }
    for (const b of blocks) {
      const house = findHouse(row[b.team]);
      const event = findEvent(sport, row[b.type]);
      const players = [row[b.p1], row[b.p2]].map((p) => cleanName(p ?? "")).filter((p) => /[a-z]/i.test(p));
      if (house && event && players.length) entries.push({ event: event.id, house, players });
    }
  }
  return entries;
}

/** Optional Winners tab: Sport | Event | Medal | House | Players. A filled row overrules the draw. */
export function parseOverrides(grid: Grid): Override[] {
  const top = grid.findIndex((r) => r.some((c) => norm(c) === "medal"));
  if (top < 0) return [];
  const header = grid[top]!.map(norm);
  const at = (...names: string[]) => column(header, names);
  const c = { sport: at("sport"), event: at("event", "category"), medal: at("medal"), house: at("house", "team"), players: at("players", "winners", "names") };
  return grid.slice(top + 1).flatMap((row): Override[] => {
    const event = findEvent(findSport(row[c.sport] ?? row[c.event]), row[c.event]);
    const medal = MEDALS.find((m) => norm(row[c.medal]) === m);
    const house = findHouse(row[c.house]);
    return event && medal && house ? [{ event: event.id, medal, house, players: splitPlayers(row[c.players] ?? "") }] : [];
  });
}

/** Every tab of the workbook → the carnival. A tab is read by its headings, not its exact name. */
export function buildCarnival(tabs: Record<string, Grid>, updatedAt: number): Carnival {
  const all = Object.entries(tabs);
  const entries = all.flatMap(([title, grid]) => parseNominations(title, grid));
  return {
    matches: resolveMatches(all.flatMap(([title, grid]) => parseFixtures(title, grid, entries))),
    entries,
    overrides: all.flatMap(([title, grid]) => (/winner|medal/i.test(title) ? parseOverrides(grid) : [])),
    updatedAt,
  };
}

/* ── Winners and points ─────────────────────────────────── */

export type Podium = Partial<Record<Medal, { house?: HouseId | undefined; players: string[] }>>;

/** Gold and silver from the final, bronze from the third-place match. */
export function podiumOf(data: Carnival, event: string): Podium {
  const list = data.matches.filter((m) => m.event === event);
  const final = list.find((m) => m.size === 2 && !m.bronze);
  const third = list.find((m) => m.bronze);
  const podium: Podium = {};
  const give = (medal: Medal, side: Side | undefined) => {
    if (side && isKnown(side)) podium[medal] = { house: side.house, players: side.players };
  };
  if (final?.winner) {
    give("gold", final.sides[final.winner - 1]);
    give("silver", final.sides[2 - final.winner]);
  }
  if (third?.winner) give("bronze", third.sides[third.winner - 1]);
  for (const o of data.overrides) if (o.event === event) podium[o.medal] = { house: o.house, players: o.players };
  return podium;
}

export type Standing = { house: House; points: number; rank: number } & Record<Medal, number>;

/** Ranked on points. The handbook gives no tie-break, so level houses share a rank. */
export function standingsOf(data: Carnival): Standing[] {
  const rows: Standing[] = HOUSES.map((house) => ({ house, points: 0, rank: 1, gold: 0, silver: 0, bronze: 0 }));
  for (const event of EVENTS) {
    const podium = podiumOf(data, event.id);
    for (const medal of MEDALS) {
      const row = rows.find((r) => r.house.id === podium[medal]?.house);
      if (!row) continue;
      row[medal]++;
      row.points += POINTS[medal];
    }
  }
  rows.sort((a, b) => b.points - a.points || b.gold - a.gold || b.silver - a.silver);
  for (const row of rows) row.rank = 1 + rows.filter((r) => r.points > row.points).length;
  return rows;
}

/** Points each house took from one event. */
export function eventPoints(podium: Podium): Partial<Record<HouseId, number>> {
  const out: Partial<Record<HouseId, number>> = {};
  for (const medal of MEDALS) {
    const house = podium[medal]?.house;
    if (house) out[house] = (out[house] ?? 0) + POINTS[medal];
  }
  return out;
}

/** Where an event has got to, in a few words. */
export function eventStage(data: Carnival, event: string): { text: string; state: "none" | "open" | "live" | "won" } {
  const gold = podiumOf(data, event).gold;
  if (gold) return { text: gold.house ? `${houseOf(gold.house).name} won` : `${gold.players.join(" & ")} won`, state: "won" };
  const list = data.matches.filter((m) => m.event === event && m.status !== "cancelled");
  if (!list.length) return { text: "Draw to come", state: "none" };
  const live = list.find((m) => m.status === "live");
  if (live) return { text: live.round, state: "live" };
  const next = list.filter((m) => m.status === "upcoming").sort((a, b) => b.size - a.size || Number(b.bronze) - Number(a.bronze))[0];
  return { text: next ? next.round : "In play", state: "open" };
}

/** Matches for a typed name: a player, a pair or a house. */
export function searchMatches(matches: Match[], query: string): Match[] {
  const q = norm(query);
  if (q.length < 2) return [];
  return matches.filter((m) =>
    m.sides.some((s) => s.players.some((p) => norm(p).includes(q)) || (s.house && norm(houseOf(s.house).name).includes(q))),
  );
}
