# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

TanStack Start (React) copied from the VANSA registration site (`~/company-tournaments/vidya-niketan/vansa-league-connect`): same server-side Google Sheets writer (service account, WebCrypto JWT), same Docker → ECS deploy script pattern. Photos go to a Google Shared Drive via the Drive API.

## Users

Employees at the Sense HQ office (Sense is an AI talent-engagement company) who are taking part in their office sports carnival. Every player must register, captains included (organiser correction on 3 Dec: "captains also need to fill"; the announcement's "captains need not" line is superseded). They open the link from an internal announcement, mostly on their phones, and fill it in one sitting. Secondary audience: the organisers (Team Athletiq / Playmo) who read the sheet and turn each row into an auction card.

## Product Purpose

An auction registration site for the Sense Carnival. Each submission becomes one player's auction card: who they are, how good they say they are at each sport, a photo and a fun fact. Success means every player has a complete, clean row (with a usable photo) in the sheet before the auction on 8 December. Later the same site becomes the carnival microsite with tournament details; that phase is out of scope for now.

## Positioning

It is the player's entry into a live auction run by their own captains, not a generic sign-up form: what they enter is literally what the room sees when their name comes up.

## Operating Context

- Auction: 8 December 2026, at the Sense HQ office.
- Carnival: 18 December 2026.
- Organised and hosted by Team Athletiq.
- Announcement copy (from the organiser): "Hello Everyone at Sense HQ! We're super excited to be hosting and organising the sports carnival for the 18th of December! As planned the auction is on the 8th of December at the Sense HQ office. Requesting everyone taking part in the carnival to fill up the form to be fully up and geared for the auction. Please note that captains need not fill up the form but it is compulsory for every player to fill it up!"

## Capabilities and Constraints

Form fields (organiser's list, nothing added):
1. Full name
2. Phone number
3. Email ID
4. Self-rating out of 5 (1 = beginner, 5 = pro) for Badminton, Table Tennis, Pickleball — short answer; players who don't play enter "NA"
5. Role in cricket (batsman, bowler, all-rounder, etc.)
6. Self-rating out of 5 in cricket (NA allowed)
7. A presentable photograph, displayed on the auction card
8. A fun fact about yourself, displayed on the auction card

- Writes one row per player to Google Sheet `1y6X7DxVCcUIr527KVYV8fhICqqM8ILjAQ8_Dl-bTiUw`; photos upload to Shared Drive `0AIiqtcU1wjOtUk9PVA` and the row stores the link. Success is shown only after both are confirmed.
- Open decisions: registration close date/time; production domain; whether ratings are chip-picked (1–5/NA) or free text.

## Brand Commitments

- Sense logo: navy wordmark "sense" with four dots — orange, yellow, green, purple (`assets/senselogo.jpeg`, source `~/Downloads/senselogo.jpeg`). Use the real logo, don't redraw it.
- "Team Athletiq" is the organiser credit.
- User's top priority: unique, non-template design; premium, simple, professional.

## Evidence on Hand

Logo only. No player photos, sponsors, venue, prize or schedule details yet — none may be invented.

## Product Principles

- One sitting on a phone: the form must be finishable in under three minutes.
- Every row must be auction-ready: valid contact, every rating answered, photo present.
- Show the player what their card will become, so the photo and fun fact get real effort.
- Corporate and premium: celebratory without being childish.
