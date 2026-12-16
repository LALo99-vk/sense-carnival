// Makes the Google Sheet the carnival site reads, or adds missing tabs to it.
//   node --env-file=.env scripts/setup-carnival-sheet.mjs            show what it would do, change nothing
//   node --env-file=.env scripts/setup-carnival-sheet.mjs --write    do it
// With no CARNIVAL_SHEET_ID in .env it makes a new sheet in the organisers' Shared Drive and prints the id.
// Tabs that already exist are never touched.
import { createSign } from "node:crypto";

const HOUSES = ["Wolves of Mars", "The Goal Diggers", "Sense Savage Strikers", "Super Kings"];
const PAIRS = ["Men's Doubles", "Women's Doubles", "Mixed Doubles"];
const ROUNDS = ["Round 1", "Round of 32", "Round of 16", "Quarter-final", "Semi-final", "Third place", "Final"];
const STATUSES = ["Upcoming", "Live", "Completed", "Walkover", "Cancelled"];
const HEADER = ["Match No", "Event", "Round", "House 1", "Pair 1", "House 2", "Pair 2", "Score 1", "Score 2", "Court", "Time", "Winner", "Status"];
const WIDTHS = [75, 130, 115, 165, 230, 165, 230, 85, 85, 85, 85, 230, 100];
const ROWS = 80;
const doubles = (score) =>
  `One row per match. Later rounds: type "Winner Match 5" in the Pair cell ("Loser Match 5" for third place). ${score} Pick a Winner only for a walkover.`;
const FIXTURES = [
  ["Cricket Fixtures", ["Cricket"], 'One row per match. Use the House cells and leave Pair empty. Later rounds: "Winner Match 1". Score as 54/3 once the match is over. After a Super Over, pick the Winner.'],
  ["Badminton Fixtures", PAIRS, doubles("Score: 21 and 15.")],
  ["Table Tennis Fixtures", PAIRS, doubles("Scores game by game: 11, 9, 11 and 8, 11, 6.")],
  ["Pickleball Fixtures", PAIRS, doubles("Score: 11 and 7.")],
];

const write = process.argv.includes("--write");
let id = process.env.CARNIVAL_SHEET_ID?.trim();
if (id && id === process.env.GOOGLE_SHEETS_ID?.trim()) throw new Error("That is the registration sheet. Use a separate spreadsheet.");

const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({ iss: process.env.GOOGLE_SA_EMAIL, scope: "https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
const key = process.env.GOOGLE_SA_PRIVATE_KEY.trim().replace(/^["']|["']$/g, "").replace(/\\n/g, "\n");
const assertion = `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(key).toString("base64url")}`;
const call = async (url, init) => {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`Google returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
};
const { access_token } = await call("https://oauth2.googleapis.com/token", {
  method: "POST",
  body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
});
const api = (url, body) =>
  call(url, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" }, ...(body && { body: JSON.stringify(body) }) });

if (!id) {
  if (!write) {
    console.log(`Would make a new sheet "Sense Sports Carnival 2026: Fixtures & Results" with tabs: ${[...FIXTURES.map(([t]) => t), "Winners"].join(", ")}`);
    process.exit(0);
  }
  const file = await api("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true", {
    name: "Sense Sports Carnival 2026: Fixtures & Results",
    mimeType: "application/vnd.google-apps.spreadsheet",
    parents: [process.env.GOOGLE_DRIVE_ID],
  });
  id = file.id;
  console.log(`CARNIVAL_SHEET_ID=${id}`);
}
const SHEET = `https://sheets.googleapis.com/v4/spreadsheets/${id}`;
const { properties, sheets } = await api(`${SHEET}?fields=properties.title,sheets.properties(title,sheetId)`);
const have = new Set(sheets.map((s) => s.properties.title));
let nextId = Math.max(0, ...sheets.map((s) => s.properties.sheetId)) + 1;
const navy = { red: 0.075, green: 0.078, blue: 0.231 };
const white = { red: 1, green: 1, blue: 1 };

const requests = [];
const added = [];
function addTab(title, note, header, rows, rowCount, widths) {
  const sheetId = nextId++;
  const line = (values, format) => ({ values: values.map((v) => ({ userEnteredValue: { stringValue: v }, userEnteredFormat: { numberFormat: { type: "TEXT" }, ...format } })) });
  requests.push(
    { addSheet: { properties: { sheetId, title, gridProperties: { rowCount, columnCount: header.length, frozenRowCount: 2 } } } },
    // Scores and times stay exactly as typed: "11, 9" must not turn into a date.
    { repeatCell: { range: { sheetId }, cell: { userEnteredFormat: { numberFormat: { type: "TEXT" } } }, fields: "userEnteredFormat.numberFormat" } },
    {
      updateCells: {
        start: { sheetId, rowIndex: 0, columnIndex: 0 },
        fields: "userEnteredValue,userEnteredFormat(textFormat,backgroundColor,numberFormat)",
        rows: [line([note]), line(header, { backgroundColor: navy, textFormat: { bold: true, foregroundColor: white } }), ...rows.map((r) => line(r))],
      },
    },
    ...widths.map((pixelSize, i) => ({ updateDimensionProperties: { range: { sheetId, dimension: "COLUMNS", startIndex: i, endIndex: i + 1 }, properties: { pixelSize }, fields: "pixelSize" } })),
  );
  added.push(title);
  return sheetId;
}
const dropdown = (sheetId, col, values, strict = true) => ({
  setDataValidation: {
    range: { sheetId, startRowIndex: 2, endRowIndex: 2 + ROWS, startColumnIndex: col, endColumnIndex: col + 1 },
    rule: { condition: { type: "ONE_OF_LIST", values: values.map((userEnteredValue) => ({ userEnteredValue })) }, strict, showCustomUi: true },
  },
});

for (const [title, events, note] of FIXTURES) {
  if (have.has(title)) continue;
  const sheetId = addTab(title, note, HEADER, [], 2 + ROWS, WIDTHS);
  requests.push(dropdown(sheetId, 1, events), dropdown(sheetId, 2, ROUNDS), dropdown(sheetId, 3, HOUSES, false), dropdown(sheetId, 5, HOUSES, false), dropdown(sheetId, 12, STATUSES));
  // The Winner list offers what that row's own House and Pair cells say.
  for (let r = 3; r < 3 + ROWS; r++)
    requests.push({
      setDataValidation: {
        range: { sheetId, startRowIndex: r - 1, endRowIndex: r, startColumnIndex: 11, endColumnIndex: 12 },
        rule: { condition: { type: "ONE_OF_RANGE", values: [{ userEnteredValue: `='${title}'!$D$${r}:$G$${r}` }] }, strict: false, showCustomUi: true },
      },
    });
}
if (!have.has("Winners")) {
  const rows = FIXTURES.flatMap(([title, events]) => events.flatMap((e) => ["Gold", "Silver", "Bronze"].map((m) => [title.replace(" Fixtures", ""), e, m, "", ""])));
  const sheetId = addTab("Winners", "Leave this empty: medals come from the draws. Fill a House here only to overrule one.", ["Sport", "Event", "Medal", "House", "Players"], rows, 2 + rows.length, [120, 140, 80, 190, 280]);
  requests.push({ ...dropdown(sheetId, 3, HOUSES), setDataValidation: { ...dropdown(sheetId, 3, HOUSES).setDataValidation, range: { sheetId, startRowIndex: 2, endRowIndex: 2 + rows.length, startColumnIndex: 3, endColumnIndex: 4 } } });
}

console.log(`Sheet: ${properties.title}\nAlready there: ${[...have].join(", ")}\n${write ? "Adding" : "Would add"}: ${added.join(", ") || "nothing"}`);
if (write && requests.length) {
  await api(`${SHEET}:batchUpdate`, { requests });
  console.log(`Done: https://docs.google.com/spreadsheets/d/${id}/edit`);
}
