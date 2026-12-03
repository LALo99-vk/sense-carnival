import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CardSaver, type CardJob, type CardResult } from "@/components/card-export";
import { listPlayersWithoutCards } from "@/lib/submit-registration";

/**
 * Organisers only: /cards-catchup?key=<CARDS_ADMIN_KEY>.
 * Lists players whose card images are missing in the sheet, then draws and saves them one by one.
 * Open it in Chrome on a laptop; keep the tab open until every row says saved.
 */
export const Route = createFileRoute("/cards-catchup")({
  validateSearch: (search: Record<string, unknown>) => ({ key: typeof search["key"] === "string" ? search["key"] : "" }),
  head: () => ({ meta: [{ name: "robots", content: "noindex" }, { title: "Card catch-up · Sense Sports Carnival" }] }),
  component: CardsCatchup,
});

type Row = Awaited<ReturnType<typeof listPlayersWithoutCards>>[number];

function CardsCatchup() {
  const { key } = Route.useSearch();
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState<string>();
  const [results, setResults] = useState<Record<string, CardResult>>({});
  const [running, setRunning] = useState(false);

  async function load() {
    setError(undefined);
    try {
      setRows(await listPlayersWithoutCards({ data: { key } }));
      setResults({});
    } catch {
      setError("Couldn't load the list. Check the key in the link.");
    }
  }

  const next = running ? rows?.find((row) => !results[row.reference]) : undefined;
  const job: CardJob | undefined = next && {
    form: { ...next, photo: "" },
    phone: next.phone,
    reference: next.reference,
    hasPhoto: true, // the server returns "" if there is no photo on file
  };

  return (
    <main className="catchup">
      <h1>Auction card catch-up</h1>
      <p>Players whose card or TV slide is missing from the sheet. Keep this tab open while it runs.</p>
      <div className="catchup-actions">
        <button type="button" onClick={load}>Load list</button>
        {rows && rows.length > 0 && <button type="button" disabled={running} onClick={() => setRunning(true)}>Make {rows.length} cards</button>}
      </div>
      {error && <p className="catchup-error">{error}</p>}
      {rows && rows.length === 0 && <p>Every player has their card. Nothing to do.</p>}
      {rows && rows.length > 0 && (
        <ol>
          {rows.map((row) => {
            const result = results[row.reference];
            return (
              <li key={row.reference}>
                Lot {row.lot} · {row.fullName} · {result ? (result.ok ? "saved" : `failed: ${result.reason}`) : next?.reference === row.reference ? "working…" : "waiting"}
              </li>
            );
          })}
        </ol>
      )}
      {job && (
        <CardSaver
          key={job.reference}
          job={job}
          onResult={(result) => setResults((current) => ({ ...current, [job.reference]: result }))}
        />
      )}
    </main>
  );
}
