/**
 * Minimal Google Sheets + Drive client for the registration backend.
 *
 * Dependency-free: the service-account JWT is signed with WebCrypto. Server-only —
 * it reads the private key from the environment.
 */
declare const process: { env: Record<string, string | undefined> };

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
// Drive scope: photos go into the organisers' Shared Drive. The service account
// can only reach drives and files that were explicitly shared with it.
const SCOPE = "https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive";
const REQUEST_TIMEOUT_MS = 15_000;

type Config = { spreadsheetId: string; driveId: string; clientEmail: string; privateKey: string };

function readConfig(): Config {
  const spreadsheetId = process.env["GOOGLE_SHEETS_ID"]?.trim();
  const clientEmail = process.env["GOOGLE_SA_EMAIL"]?.trim();
  const driveId = process.env["GOOGLE_DRIVE_ID"]?.trim();
  const rawKey = process.env["GOOGLE_SA_PRIVATE_KEY"];
  if (!spreadsheetId || !driveId || !clientEmail || !rawKey) {
    throw new Error("Google is not configured: set GOOGLE_SHEETS_ID, GOOGLE_DRIVE_ID, GOOGLE_SA_EMAIL and GOOGLE_SA_PRIVATE_KEY.");
  }
  // Env files store the PEM with literal "\n" and sometimes wrap it in quotes.
  return { spreadsheetId, driveId, clientEmail, privateKey: rawKey.trim().replace(/^["']|["']$/g, "").replace(/\\n/g, "\n") };
}

export class SheetsError extends Error {
  readonly status: number | undefined;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "SheetsError";
    this.status = status;
  }
  /** Rate limits, server errors and network failures are worth another attempt. */
  get retryable() {
    return this.status === undefined || this.status === 429 || this.status >= 500;
  }
}

function base64Url(bytes: ArrayBuffer | string) {
  const binary = typeof bytes === "string" ? bytes : String.fromCharCode(...new Uint8Array(bytes));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToDer(pem: string): ArrayBuffer {
  const body = pem.replace(/-----BEGIN [^-]+-----/, "").replace(/-----END [^-]+-----/, "").replace(/\s+/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

let cachedToken: { value: string; expiresAt: number } | undefined;

async function accessToken(config: Config): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64Url(
    JSON.stringify({ iss: config.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }),
  )}`;
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(config.privateKey), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const response = await send(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${unsigned}.${base64Url(signature)}`,
  });
  const json = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
  return json.access_token;
}

async function send(url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (error) {
    throw new SheetsError(`Network error talking to Google: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) throw new SheetsError(`Google returned ${response.status}: ${(await response.text()).slice(0, 300)}`, response.status);
  return response;
}

/** Calls the Sheets API for the configured spreadsheet. `path` starts after the spreadsheet id. */
export async function sheetsApi<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const config = readConfig();
  const token = await accessToken(config);
  const response = await send(`${SHEETS_API}/${config.spreadsheetId}${path}`, {
    method: init.method ?? "GET",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: init.body === undefined ? null : JSON.stringify(init.body),
  });
  return (await response.json()) as T;
}

async function authed(url: string, init: { method?: string; headers?: Record<string, string>; body?: BodyInit | null } = {}) {
  const config = readConfig();
  const token = await accessToken(config);
  return { config, response: await send(url, { method: init.method ?? "GET", headers: { authorization: `Bearer ${token}`, ...init.headers }, body: init.body ?? null }) };
}

const folderIds = new Map<string, string>();

/** Id of a top-level folder in the Shared Drive, created on first use. */
async function folderId(name: string): Promise<string> {
  const known = folderIds.get(name);
  if (known) return known;
  const { driveId } = readConfig();
  const q = encodeURIComponent(`name = '${name.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and '${driveId}' in parents and trashed = false`);
  const common = `supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=drive&driveId=${driveId}`;
  const found = (await (await authed(`${DRIVE_API}/files?q=${q}&${common}&fields=files(id)`)).response.json()) as { files: { id: string }[] };
  let id = found.files[0]?.id;
  if (!id) {
    const created = await authed(`${DRIVE_API}/files?supportsAllDrives=true&fields=id`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [driveId] }),
    });
    id = ((await created.response.json()) as { id: string }).id;
  }
  folderIds.set(name, id);
  return id;
}

/** Uploads a file into a Shared Drive folder and returns its link. Throws unless Drive confirms it. */
export async function uploadToDrive(folder: string, fileName: string, mimeType: string, bytes: Uint8Array): Promise<{ id: string; link: string }> {
  const parent = await folderId(folder);
  const boundary = `sense${crypto.randomUUID().replace(/-/g, "")}`;
  const head = new TextEncoder().encode(
    `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: fileName, parents: [parent] })}\r\n--${boundary}\r\ncontent-type: ${mimeType}\r\n\r\n`,
  );
  const tail = new TextEncoder().encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(head.length + bytes.length + tail.length);
  body.set(head, 0);
  body.set(bytes, head.length);
  body.set(tail, head.length + bytes.length);
  const { response } = await authed(`${DRIVE_UPLOAD}?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink,size`, {
    method: "POST",
    headers: { "content-type": `multipart/related; boundary=${boundary}` },
    body,
  });
  const file = (await response.json()) as { id?: string; webViewLink?: string; size?: string };
  if (!file.id || !file.webViewLink || Number(file.size) !== bytes.length) {
    throw new SheetsError(`Could not confirm the upload of ${fileName} (Drive reported ${file.size ?? "no"} bytes of ${bytes.length}).`);
  }
  return { id: file.id, link: file.webViewLink };
}

/**
 * Confirms a photo uploaded earlier is in our photo folder and gives it its final name.
 * Throws unless Drive confirms, so a submission can't point at a missing or foreign file.
 */
export async function claimDriveFile(folder: string, fileId: string, fileName: string): Promise<{ id: string; link: string }> {
  const parent = await folderId(folder);
  const url = `${DRIVE_API}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`;
  // The id comes from the browser: look before renaming, so only a fresh upload can be claimed.
  const before = (await (await authed(`${url}&fields=name,parents,trashed`)).response.json()) as { name?: string; parents?: string[]; trashed?: boolean };
  if (before.trashed || !before.parents?.includes(parent) || !(before.name?.startsWith("Not submitted yet") || before.name === fileName)) {
    throw new SheetsError("Could not confirm the photo: please add it again.", 400);
  }
  const { response } = await authed(`${url}&fields=id,webViewLink,parents,trashed`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: fileName }),
  });
  const file = (await response.json()) as { id?: string; webViewLink?: string; parents?: string[]; trashed?: boolean };
  if (!file.id || !file.webViewLink || file.trashed || !file.parents?.includes(parent)) {
    throw new SheetsError("Could not confirm the photo: it is not in the photo folder.", 400);
  }
  return { id: file.id, link: file.webViewLink };
}

/** Drive file id from a webViewLink (https://drive.google.com/file/d/<id>/view…). */
export function driveIdFromLink(link: string | undefined) {
  return link?.match(/\/d\/([A-Za-z0-9_-]{10,100})/)?.[1];
}

/** Downloads a file from the Shared Drive. */
export async function downloadDriveFile(fileId: string): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const { response } = await authed(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`);
  return { bytes: new Uint8Array(await response.arrayBuffer()), mimeType: response.headers.get("content-type") ?? "image/jpeg" };
}

/** Files in a top-level Shared Drive folder (not trashed). For maintenance scripts. */
export async function listDriveFolder(folder: string): Promise<{ id: string; name: string; size?: string }[]> {
  const parent = await folderId(folder);
  const { driveId } = readConfig();
  const q = encodeURIComponent(`'${parent}' in parents and trashed = false`);
  const { response } = await authed(`${DRIVE_API}/files?q=${q}&supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=drive&driveId=${driveId}&pageSize=1000&fields=files(id,name,size)`);
  return ((await response.json()) as { files: { id: string; name: string; size?: string }[] }).files;
}

/** Moves a file to the Shared Drive's trash (recoverable for 30 days), e.g. a card that was replaced. */
export async function trashDriveFile(fileId: string): Promise<void> {
  await authed(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
}

/** A1 range for a tab, quoted so names with spaces and brackets work. */
export const tabRange = (tab: string, cells: string) => encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${cells}`);

/** Retries an operation on transient failures: 3 attempts, backing off 0.5s then 1.5s. */
export async function withRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const retryable = error instanceof SheetsError && error.retryable;
      if (!retryable || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt === 1 ? 500 : 1500));
    }
  }
}
