// Layout of the Sense Carnival registrations spreadsheet. Shared by the server code
// that writes registrations and by scripts/setup-sheet.ts, which creates the tabs,
// so this file must stay free of imports.
//
// Organisers may sort rows or add their own columns to the right of the last
// column, but must not insert, delete or reorder the columns listed here: the
// site writes by position.

/** One row per player, matched on phone number. Registering again updates the row. */
export const PLAYERS_TAB = "Players";
/** Every form submission, in the order received. Rows are only ever added. */
export const LOG_TAB = "All submissions";

const CARD_HEADERS = ["Full name", "Phone number", "Email ID", "Badminton (1-5)", "Table tennis (1-5)", "Pickleball (1-5)", "Cricket role", "Cricket (1-5)", "Fun fact", "Photo"];
const TRACKING_HEADERS = ["Registered at (IST)", "Last updated (IST)", "Times updated", "Latest reference"];

export const PLAYER_HEADERS = ["Lot no.", ...CARD_HEADERS, ...TRACKING_HEADERS];
export const LOG_HEADERS = ["Reference", "Received at (IST)", "Saved", "Lot no.", ...CARD_HEADERS];

// Zero-based column positions the server relies on.
export const PLAYER_COL = { lot: 0, phone: 2, registeredAt: 11, timesUpdated: 13, reference: 14 } as const;
export const LOG_COL = { reference: 0 } as const;

export const PLAYER_LAST_COLUMN = "O"; // PLAYER_HEADERS.length === 15
export const LOG_LAST_COLUMN = "N"; // LOG_HEADERS.length === 14
export const LOG_SAVED_COLUMN = "C";

/** Folder inside the Shared Drive that holds the auction-card photos. */
export const PHOTO_FOLDER = "Player photos";
