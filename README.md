# Sense Sports Carnival 2026

`/` is the carnival site: fixtures, winners and the house points table, read live from a Google Sheet. Open `/?demo=1` to see it with made-up results. The closed registration form is at `/registration`, the auction screen at `/auction/index.html`.

## Carnival sheet

`CARNIVAL_SHEET_ID` in `.env` (and in the deploy settings) points at the results sheet. Never use the registration sheet, which holds phone numbers.

- One tab per sport: "Cricket Fixtures", "Badminton Fixtures", "Table Tennis Fixtures", "Pickleball Fixtures". One row per match; later rounds say "Winner Match 3" / "Loser Match 3".
- Medals and points come from the final and the third-place match. A row filled in the "Winners" tab overrules them.
- The captains' nomination tabs (CRICKET, BADMINTON, ...) can be copied into the same sheet: until a draw is in, the site lists those pairs. Phone numbers are never sent to the browser.

`node --env-file=.env scripts/setup-carnival-sheet.mjs` shows which tabs are missing; add `--write` to create them. Logic is in `src/lib/carnival/model.ts`, tests beside it.

## Auction-card registration

Every player at Sense HQ fills in this form before the auction on 8 December. As they type, their auction card builds live; that card is what the room sees when their name is called. Captains register too (organiser update, 3 Dec).

- Rows land in the "Players" tab (one row per phone number, with a lot number) and every attempt in "All submissions".
- Photos land in the Shared Drive folder "Player photos"; the row stores the Drive link.

## Run locally

    npm install
    npm run dev          # http://localhost:8080 (needs .env, see .env.example)

## Set up the sheet tabs (safe to re-run)

    node --experimental-strip-types --env-file=.env scripts/setup-sheet.ts
