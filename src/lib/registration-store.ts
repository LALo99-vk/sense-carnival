/**
 * Saves an auction-card registration. Server-only.
 *
 * A submission only counts as saved once Google has confirmed every step:
 *   0. (Earlier, while the player is still filling the form) upload the photo to the
 *      Shared Drive; Drive must report the full size. See uploadPhoto().
 *   1. Confirm that photo is in the photo folder and give it its final name, while
 *      reading the Players tab at the same time.
 *   2. Add the player to "Players" with the next lot number, or update their row
 *      if this phone number registered before (they keep their lot number).
 *   3. Record the submission in "All submissions" as saved. If anything failed,
 *      the attempt is still recorded there as "No" with the reason.
 * Any failure throws, and the form tells the player nothing was confirmed.
 * Uploading the photo ahead (the slowest part, ~3 s) and three round trips to Google
 * instead of six keep the submit wait to about two seconds.
 */
import { claimDriveFile, sheetsApi, tabRange, uploadToDrive, withRetry, SheetsError } from "./google-sheets";
import { LOG_LAST_COLUMN, LOG_TAB, PHOTO_FOLDER, PLAYER_COL, PLAYER_LAST_COLUMN, PLAYERS_TAB } from "./sheet-layout";
import type { SubmissionData } from "./registration";

export type SaveResult = { reference: string; lot: string; action: "new" | "updated"; savedAt: string };

type ValueRange = { values?: string[][] };
type WriteResponse = { updatedRange?: string; updatedRows?: number; updatedData?: ValueRange };

/** "2026-12-03 18:45:12": sorts correctly as text and needs no locale parsing. */
export function formatIst(date: Date) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "medium" }).format(date);
}

/** Short, readable reference, e.g. SNS-1203-K7Q2. */
function newReference(date: Date) {
  const [, month, day] = formatIst(date).slice(0, 10).split("-");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const random = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => alphabet[byte % alphabet.length]).join("");
  return `SNS-${month}${day}-${random}`;
}

// One sheet write at a time per server instance, so two players submitting together
// can't both take the same lot number.
let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

function rowNumberOf(updatedRange: string | undefined) {
  const match = updatedRange?.match(/![A-Z]+(\d+)/);
  if (!match) throw new SheetsError(`Google did not report which row was written (${updatedRange ?? "no range"}).`);
  return Number(match[1]);
}

/** Throws unless Google echoed back exactly the row we sent. */
function verifyWrite(response: WriteResponse, sent: string[], what: string) {
  const echoed = response.updatedData?.values?.[0] ?? [];
  const mismatch = sent.findIndex((value, index) => value !== (echoed[index] ?? ""));
  if ((response.updatedRows ?? 0) !== 1 || mismatch !== -1) {
    throw new SheetsError(`Could not confirm ${what}: Google reported ${response.updatedRows ?? 0} rows written${mismatch === -1 ? "" : `, column ${mismatch + 1} differs`}.`);
  }
}

async function readRows(tab: string, lastColumn: string) {
  const data = await sheetsApi<ValueRange>(`/values/${tabRange(tab, `A2:${lastColumn}`)}?valueRenderOption=FORMATTED_VALUE`);
  return data.values ?? [];
}

/** Writes into the next empty row. OVERWRITE (not INSERT_ROWS) keeps the plain data formatting. */
async function appendRow(tab: string, lastColumn: string, row: string[], what: string) {
  const response = await sheetsApi<{ updates: WriteResponse }>(
    `/values/${tabRange(tab, `A1:${lastColumn}`)}:append?valueInputOption=RAW&insertDataOption=OVERWRITE&includeValuesInResponse=true`,
    { method: "POST", body: { values: [row] } },
  );
  verifyWrite(response.updates, row, what);
  return rowNumberOf(response.updates.updatedRange);
}

async function writeRow(tab: string, cells: string, row: string[], what: string) {
  const response = await sheetsApi<WriteResponse>(`/values/${tabRange(tab, cells)}?valueInputOption=RAW&includeValuesInResponse=true`, {
    method: "PUT",
    body: { values: [row] },
  });
  verifyWrite(response, row, what);
}

/** Lot numbers are 3 digits ("007") so they sort as text too. */
const lotLabel = (n: number) => String(n).padStart(3, "0");

function cardColumns(data: SubmissionData, photoLink: string) {
  return [data.fullName, data.phone, data.email, data.badminton, data.tableTennis, data.pickleball, data.cricketRole, data.cricket, data.funFact, photoLink];
}

async function savePlayer(rows: string[][], data: SubmissionData, photoLink: string, at: string, reference: string): Promise<{ lot: string; action: SaveResult["action"] }> {
  const index = rows.findIndex((r) => r[PLAYER_COL.phone] === data.phone);
  const existing = rows[index];

  if (index === -1 || !existing) {
    const highest = rows.reduce((max, r) => Math.max(max, Number(r[PLAYER_COL.lot]) || 0), 0);
    const lot = lotLabel(highest + 1);
    await appendRow(PLAYERS_TAB, PLAYER_LAST_COLUMN, [lot, ...cardColumns(data, photoLink), at, at, "0", reference], "your row in Players");
    return { lot, action: "new" };
  }
  const lot = existing[PLAYER_COL.lot] || lotLabel(index + 1);
  // A retry of a write that already landed: nothing more to do.
  if (existing[PLAYER_COL.reference] === reference) return { lot, action: existing[PLAYER_COL.timesUpdated] === "0" ? "new" : "updated" };
  const timesUpdated = String((Number(existing[PLAYER_COL.timesUpdated]) || 0) + 1);
  const row = [lot, ...cardColumns(data, photoLink), existing[PLAYER_COL.registeredAt] || at, at, timesUpdated, reference];
  const rowNumber = index + 2;
  await writeRow(PLAYERS_TAB, `A${rowNumber}:${PLAYER_LAST_COLUMN}${rowNumber}`, row, "your row in Players");
  return { lot, action: "updated" };
}

function photoBytes(dataUrl: string) {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Uploads a photo as soon as it is picked; the file is named for its player at submit time. */
export async function uploadPhoto(photo: string): Promise<{ photoId: string }> {
  const file = await withRetry(() => uploadToDrive(PHOTO_FOLDER, `Not submitted yet – ${crypto.randomUUID().slice(0, 8)}.jpg`, "image/jpeg", photoBytes(photo)));
  return { photoId: file.id };
}

export async function saveRegistration(data: SubmissionData): Promise<SaveResult> {
  const now = new Date();
  const at = formatIst(now);
  const reference = newReference(now);
  const safeName = data.fullName.replace(/[\\/:*?"<>|]/g, "").trim();
  const claim = withRetry(() => claimDriveFile(PHOTO_FOLDER, data.photoId, `${safeName} – ${data.phone} – ${reference}.jpg`));
  claim.catch(() => undefined);

  return serialize(async () => {
    let photoLink = "";
    try {
      const [photo, rows] = await Promise.all([claim, withRetry(() => readRows(PLAYERS_TAB, PLAYER_LAST_COLUMN))]);
      photoLink = photo.link;
      // Retries re-read the tab, so a write that landed but lost its reply is recognised by its reference.
      let first = true;
      const { lot, action } = await withRetry(async () => {
        const current = first ? rows : await readRows(PLAYERS_TAB, PLAYER_LAST_COLUMN);
        first = false;
        return savePlayer(current, data, photoLink, at, reference);
      });
      await withRetry(() => appendRow(LOG_TAB, LOG_LAST_COLUMN, [reference, at, action === "new" ? "Yes, new player" : "Yes, updated", lot, ...cardColumns(data, photoLink)], "the submission log"));
      return { reference, lot, action, savedAt: at };
    } catch (error) {
      // Keep a record of the failed attempt for the organisers; never let this hide the real error.
      const reason = error instanceof Error ? error.message.slice(0, 200) : String(error);
      await appendRow(LOG_TAB, LOG_LAST_COLUMN, [reference, at, `No: ${reason}`, "", ...cardColumns(data, photoLink)], "the submission log").catch(() => undefined);
      throw error;
    }
  });
}
