# Sense Carnival 2026 — auction-card registration

Every player at Sense HQ fills in this form before the auction on 8 December. As they type, their auction card builds live; that card is what the room sees when their name is called. Captains register too (organiser update, 3 Dec).

- Rows land in the "Players" tab (one row per phone number, with a lot number) and every attempt in "All submissions".
- Photos land in the Shared Drive folder "Player photos"; the row stores the Drive link.

## Run locally

    npm install
    npm run dev          # http://localhost:8080 (needs .env, see .env.example)

## Set up the sheet tabs (safe to re-run)

    node --experimental-strip-types --env-file=.env scripts/setup-sheet.ts
