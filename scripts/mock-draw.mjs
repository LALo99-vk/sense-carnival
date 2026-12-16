// Mock draw and schedule from the real squads: registration sheet (gender, self-ratings) + auction sheet (houses).
//   node --env-file=.env scripts/mock-draw.mjs [seed]           print it with a fairness report, write nothing
//   node --env-file=.env scripts/mock-draw.mjs [seed] --write   put it in the results sheet, only if its fixture tabs are empty
// Both source sheets are only read. Phone numbers and emails are never requested.
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";

/* ── Assumptions: ask the venue and the organiser before a real draw ── */
const START = 9 * 60 + 30;
const COURTS = { Cricket: ["Turf"], Badminton: ["Court 1", "Court 2"], "Table Tennis": ["Table 1", "Table 2"], Pickleball: ["Court 1", "Court 2"] };
const MINUTES = { Cricket: 60, Badminton: 20, "Table Tennis": 20, Pickleball: 20 };
const GAP = 10; // the handbook asks players to report 10 minutes before
const PAIRS_PER_HOUSE = { Men: 2, Women: 1, Mixed: 1 };

const seed = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 20261218);
let state = seed >>> 0;
const random = () => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* ── Google ── */
const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({ iss: process.env.GOOGLE_SA_EMAIL, scope: "https://www.googleapis.com/auth/spreadsheets", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
const key = process.env.GOOGLE_SA_PRIVATE_KEY.trim().replace(/^["']|["']$/g, "").replace(/\\n/g, "\n");
const assertion = `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(key).toString("base64url")}`;
const { access_token } = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }) })).json();
const api = async (id, path, body) => {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}${path}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" }, ...(body && { body: JSON.stringify(body) }) });
  if (!res.ok) throw new Error(`Google returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
};
const read = async (id, range) => (await api(id, `/values/${encodeURIComponent(range)}`)).values ?? [];

/* ── Squads ── */
const REG = process.env.GOOGLE_SHEETS_ID;
const AUCTION = readFileSync("auction/sheet-id.txt", "utf8").trim();
const norm = (s) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const tidy = (s) => s.replace(/\s+/g, " ").trim().split(" ").map((w) => (w.length > 2 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w)).join(" ");

/** Find the columns by heading, then ask Google for those columns only. */
async function people(tab) {
  const rows = await read(REG, `'${tab}'!A1:Z6`);
  const top = rows.findIndex((r) => r.some((c) => norm(c) === "full name"));
  if (top < 0) throw new Error(`No "Full name" heading in ${tab}`);
  const want = { name: /^full name$/, gender: /^gender$/, Badminton: /^badminton/, "Table Tennis": /^table tennis/, Pickleball: /^pickleball/, Cricket: /^cricket \(/ };
  const keys = Object.keys(want);
  const ranges = keys.map((k) => {
    const i = rows[top].findIndex((c) => want[k].test(norm(c)));
    if (i < 0) throw new Error(`No ${k} column in ${tab}`);
    const col = String.fromCharCode(65 + i);
    return `ranges=${encodeURIComponent(`'${tab}'!${col}${top + 2}:${col}200`)}`;
  });
  const { valueRanges } = await api(REG, `/values:batchGet?${ranges.join("&")}`);
  const cols = valueRanges.map((v) => v.values ?? []);
  return cols[0].flatMap((_, r) => {
    const p = Object.fromEntries(keys.map((k, c) => [k, cols[c][r]?.[0] ?? ""]));
    return p.name.trim() && p.gender ? [p] : [];
  });
}
const rating = (p, sport) => Number(p[sport]) || 0; // NA counts as "does not play"

const players = await people("Players");
const captains = await people("Captains");
const setup = await read(AUCTION, "'Setup'!A1:C40");
const houseTop = setup.findIndex((r) => r[0] === "House");
const captainRows = setup.slice(houseTop + 1, houseTop + 5);
const houses = captainRows.map((r) => r[0]);
const squads = Object.fromEntries(houses.map((h) => [h, []]));
const missing = [];
const SPELLING = { mitali: "mithali", rakshita: "rakshitha" };
for (const [house, ...caps] of captainRows)
  for (const cap of caps.slice(0, 2)) {
    const first = norm(cap);
    const found = captains.find((p) => [first, SPELLING[first]].includes(norm(p.name).split(" ")[0]));
    if (found) squads[house].push({ ...found, name: tidy(found.name) });
    else missing.push(`captain ${cap}`);
  }
const log = await read(AUCTION, "'Auction Log'!B5:C400");
for (const [name, house] of log) {
  if (!name || !house) continue;
  const found = players.find((p) => norm(p.name) === norm(name));
  if (found && squads[house]) squads[house].push({ ...found, name: tidy(found.name) });
  else missing.push(name);
}

/* ── Pairs: random, but whoever has the fewest events so far goes first, so everyone gets a game ── */
const used = new Map();
const count = (p) => used.get(p.name) ?? 0;
const draft = (pool, n) => shuffle(pool).sort((a, b) => count(a) - count(b)).slice(0, n);
const cricketSquad = Object.fromEntries(houses.map((h) => [h, shuffle(squads[h].filter((p) => rating(p, "Cricket"))).sort((a, b) => rating(b, "Cricket") - rating(a, "Cricket")).slice(0, 10)]));
for (const h of houses) for (const p of cricketSquad[h]) used.set(p.name, count(p) + 1);

const events = [];
const notes = [];
for (const sport of ["Badminton", "Table Tennis", "Pickleball"])
  for (const kind of ["Women", "Mixed", "Men"]) {
    const entries = [];
    for (const h of houses) {
      const plays = squads[h].filter((p) => rating(p, sport));
      const men = plays.filter((p) => p.gender === "Male");
      const women = plays.filter((p) => p.gender === "Female");
      const n = PAIRS_PER_HOUSE[kind];
      let picked = kind === "Men" ? draft(men, 2 * n) : kind === "Women" ? draft(women, 2 * n) : null;
      const pairs = [];
      if (kind === "Mixed") {
        const [m, w] = [draft(men, n), draft(women, n)];
        for (let i = 0; i < Math.min(m.length, w.length); i++) pairs.push([m[i], w[i]]);
      } else {
        picked = shuffle(picked);
        for (let i = 0; i + 1 < picked.length; i += 2) pairs.push([picked[i], picked[i + 1]]);
      }
      if (pairs.length < n) notes.push(`${sport} ${kind}: ${h} can enter ${pairs.length} of ${n} (${kind === "Men" ? men.length : women.length} who rated themselves)`);
      for (const pair of pairs) {
        for (const p of pair) used.set(p.name, count(p) + 1);
        entries.push({ house: h, people: pair.map((p) => p.name) });
      }
    }
    events.push({ sport, name: kind === "Mixed" ? "Mixed Doubles" : `${kind}'s Doubles`, entries });
  }
events.unshift({ sport: "Cricket", name: "Cricket", entries: houses.map((h) => ({ house: h, people: cricketSquad[h].map((p) => p.name) })) });

/* ── Draw: round 1 house v house; a house's two pairs sit in opposite halves ── */
const BYE = { house: "", people: [], bye: true };
function slots(entries) {
  if (entries.length > 4) {
    const halves = [[], []];
    for (const h of shuffle(houses)) {
      const from = halves[0].length > halves[1].length ? 1 : 0;
      shuffle(entries.filter((e) => e.house === h)).forEach((e, i) => halves[(i + from) % 2].push(e));
    }
    return halves.flatMap((half) => pad(shuffle(half)));
  }
  return pad(shuffle(entries));
}
const pad = (list) => {
  // Two pairs in the whole event: they simply play the final.
  if (list.length === 2) return list;
  const out = [...list];
  while (out.length < 4) out.splice(out.length === 3 ? 1 : out.length, 0, BYE);
  return out;
};
const matches = [];
const isWalk = (m) => Boolean(m.a.side?.bye || m.b.side?.bye);
for (const e of events) {
  let round = slots(e.entries).map((s) => ({ side: s, might: s.people }));
  const add = (name, a, b) => {
    const m = { sport: e.sport, event: e.name, round: name, a, b, might: [...new Set([...a.might, ...b.might])], after: [a.from, b.from].filter(Boolean) };
    matches.push(m);
    return m;
  };
  while (round.length > 1) {
    const name = { 8: "Quarter-final", 4: "Semi-final", 2: "Final" }[round.length];
    const ms = [];
    for (let i = 0; i < round.length; i += 2) ms.push(add(name, round[i], round[i + 1]));
    // Three pairs: only one semi-final is played, so its loser takes bronze unopposed.
    const loser = (m) => (isWalk(m) ? { side: BYE, might: [] } : { from: m, loser: true, might: m.might });
    if (round.length === 4) add("Third place", loser(ms[0]), loser(ms[1]));
    round = ms.map((m) => ({ from: m, might: m.might }));
  }
}

/* ── Schedule: no one who could be in two matches is ever due on two courts ── */
const ORDER = { "Quarter-final": 0, "Semi-final": 1, "Third place": 2, Final: 3 };
/** The third-place match and the final of one event can't share a player, so they may overlap. */
const apart = (m, n) => m.event === n.event && m.sport === n.sport && [m.round, n.round].sort().join() === "Final,Third place";
function schedule(list, fixed) {
  const placed = new Map();
  const free = Object.fromEntries(Object.entries(COURTS).map(([s, c]) => [s, c.map(() => START)]));
  const busy = new Map();
  const put = (m, start, court) => {
    const end = start + MINUTES[m.sport];
    placed.set(m, { start, end, court });
    for (const p of m.might) busy.set(p, [...(busy.get(p) ?? []), { m, start, end }]);
  };
  for (const [m, start] of fixed) put(m, start, COURTS.Cricket[0]);
  for (const m of list) if (isWalk(m)) placed.set(m, { start: START, end: START });
  const todo = list.filter((m) => !placed.has(m));
  for (let t = START; todo.length && t < 20 * 60; t += 5)
    for (let i = 0; i < todo.length; i++) {
      const m = todo[i];
      const court = free[m.sport].findIndex((f) => f <= t);
      if (court < 0) continue;
      if (m.after.some((f) => !placed.has(f) || placed.get(f).end + (isWalk(f) ? 0 : GAP) > t)) continue;
      const end = t + MINUTES[m.sport];
      if (m.might.some((p) => (busy.get(p) ?? []).some((b) => !apart(m, b.m) && t < b.end + GAP && b.start < end + GAP))) continue;
      put(m, t, COURTS[m.sport][court]);
      free[m.sport][court] = end;
      todo.splice(i--, 1);
    }
  return todo.length ? null : placed;
}
// Cricket needs half of every house at once, so its four slots are fixed first and the courts fill in around them.
const cricket = Object.groupBy(matches.filter((m) => m.sport === "Cricket"), (m) => m.round);
let best = null;
for (let second = START + 60; second <= START + 180; second += 30)
  for (let medals = second + 70; medals <= 17 * 60; medals += 20)
    for (let i = 0; i < 40; i++) {
      const fixed = [[cricket["Semi-final"][0], START], [cricket["Semi-final"][1], second], [cricket["Third place"][0], medals], [cricket["Final"][0], medals + 60]];
      const order = shuffle(matches).sort((a, b) => ORDER[a.round] - ORDER[b.round] + (random() - 0.5) * 2);
      const placed = schedule(order, fixed);
      if (!placed) continue;
      const times = [...placed.values()].map((p) => p.end);
      const score = Math.max(...times) * 1000 + times.reduce((a, b) => a + b, 0) / times.length;
      if (!best || score < best.score) best = { score, end: Math.max(...times), placed };
    }

/* ── Number each sport in playing order and print ── */
const clock = (t) => `${((Math.floor(t / 60) + 11) % 12) + 1}:${String(t % 60).padStart(2, "0")} ${t >= 720 ? "PM" : "AM"}`;
const tabs = {};
for (const sport of Object.keys(COURTS)) {
  const list = matches.filter((m) => m.sport === sport).sort((a, b) => best.placed.get(a).start - best.placed.get(b).start || ORDER[a.round] - ORDER[b.round]);
  list.forEach((m, i) => (m.no = i + 1));
  tabs[`${sport} Fixtures`] = list.map((m) => {
    const { start, court } = best.placed.get(m);
    const side = (s) => {
      if (s.from) return sport === "Cricket" ? [`${s.loser ? "Loser" : "Winner"} Match ${s.from.no}`, ""] : ["", `${s.loser ? "Loser" : "Winner"} Match ${s.from.no}`];
      if (s.side.bye) return sport === "Cricket" ? ["BYE", ""] : ["", "BYE"];
      return [s.side.house, sport === "Cricket" ? "" : s.side.people.join(" & ")];
    };
    return [String(m.no), m.event, m.round, ...side(m.a), ...side(m.b), "", "", isWalk(m) ? "" : court, isWalk(m) ? "" : clock(start), "", "Upcoming"];
  });
}

console.log(`Seed ${seed}. Squads: ${houses.map((h) => `${h} ${squads[h].length} (${squads[h].filter((p) => p.gender === "Female").length} women)`).join(", ")}`);
if (missing.length) console.log("NOT MATCHED:", missing.join(", "));
for (const n of notes) console.log("short:", n);
for (const [tab, rows] of Object.entries(tabs)) {
  console.log(`\n${tab}`);
  for (const r of rows) console.log(`  M${r[0].padEnd(3)}${r[10].padEnd(9)}${r[9].padEnd(8)}${r[1].padEnd(16)}${r[2].padEnd(14)}${[r[3], r[4]].filter(Boolean).join(": ")}  v  ${[r[5], r[6]].filter(Boolean).join(": ")}`);
}

/* ── Checks ── */
const first = matches.filter((m) => !m.a.from && !m.b.from && m.round !== "Third place");
const tally = (f) => houses.map((h) => `${h} ${f(h)}`).join(", ");
console.log(`\nEnds ${clock(best.end)}. ${matches.filter((m) => !isWalk(m)).length} matches.`);
console.log("Byes:", tally((h) => first.filter((m) => isWalk(m) && [m.a, m.b].some((s) => s.side.house === h)).length));
console.log("Same house in round 1:", first.filter((m) => m.a.side.house && m.a.side.house === m.b.side.house).length);
const meet = {};
for (const m of first) if (!isWalk(m)) { const k = [m.a.side.house, m.b.side.house].sort().join(" v "); meet[k] = (meet[k] ?? 0) + 1; }
console.log("Round 1 meetings:", JSON.stringify(meet));
const all = houses.flatMap((h) => squads[h]);
console.log("Events per player:", JSON.stringify(all.reduce((o, p) => ({ ...o, [count(p)]: (o[count(p)] ?? 0) + 1 }), {})), "none:", all.filter((p) => !count(p)).map((p) => p.name).join(", ") || "nobody");
let clashes = 0;
const list = matches.filter((m) => !isWalk(m));
for (const m of list) for (const n of list) if (m !== n && !apart(m, n) && m.might.some((p) => n.might.includes(p))) { const [x, y] = [best.placed.get(m), best.placed.get(n)]; if (x.start < y.end + GAP && y.start < x.end + GAP) clashes++; }
console.log("Player clashes:", clashes);

if (process.argv.includes("--write")) {
  const id = process.env.CARNIVAL_SHEET_ID;
  for (const tab of Object.keys(tabs)) if ((await read(id, `'${tab}'!A3:M82`)).some((r) => r.some(Boolean))) throw new Error(`${tab} already has matches. Nothing written.`);
  const data = Object.entries(tabs).map(([tab, rows]) => ({ range: `'${tab}'!A3:M${rows.length + 2}`, values: rows }));
  for (const tab of Object.keys(tabs)) {
    const note = (await read(id, `'${tab}'!A1`))[0]?.[0] ?? "";
    if (!note.startsWith("MOCK")) data.push({ range: `'${tab}'!A1`, values: [[`MOCK DRAW, NOT FINAL. ${note}`]] });
  }
  const { totalUpdatedRows } = await api(id, "/values:batchUpdate", { valueInputOption: "RAW", data });
  console.log(`Written: ${totalUpdatedRows} rows.`);
}
