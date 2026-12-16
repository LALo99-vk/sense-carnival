import { createServerFn } from "@tanstack/react-start";
import { demoTabs } from "./demo";
import { buildCarnival, findSport, type Carnival } from "./model";
import { fetchTabs, readSheetsConfig } from "./sheets";

const CACHE_MS = 15_000;
let cache: Carnival | null = null;
let inFlight: Promise<Carnival> | null = null;

async function read(): Promise<Carnival> {
  const config = readSheetsConfig();
  if (!config) return buildCarnival({}, Date.now());
  try {
    const tabs = await fetchTabs(config, (title) => findSport(title) !== undefined || /winner|medal/i.test(title));
    return (cache = buildCarnival(tabs, Date.now()));
  } catch (error) {
    console.error("[carnival] sheet read failed:", error);
    // Keep the last good copy on screen rather than blanking the site mid-event.
    if (cache) return cache;
    return { ...buildCarnival({}, Date.now()), error: "Could not load the scores." };
  }
}

/** Everyone polling at once shares one read of the sheet. */
async function readLive(): Promise<Carnival> {
  if (cache && Date.now() - cache.updatedAt < CACHE_MS) return cache;
  inFlight ??= read().finally(() => (inFlight = null));
  return inFlight;
}

export const getCarnival = createServerFn({ method: "GET" })
  .validator((input: { demo?: boolean } | undefined) => ({ demo: Boolean(input?.demo) }))
  .handler(async ({ data }): Promise<Carnival> =>
    data.demo ? { ...buildCarnival(demoTabs(), Date.now()), demo: true } : readLive(),
  );
