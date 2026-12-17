import { useState } from "react";
import { ArrowRight, Medal as MedalIcon, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  EVENTS, HOUSES, MEDALS, POINTS, SPORTS, eventOf, eventPoints, eventStage, eventsIn, fullName, podiumOf, searchMatches, sportOf, standingsOf,
  type Carnival, type EventMeta, type Match, type Medal, type SportId,
} from "@/lib/carnival/model";
import { GENERAL_RULES, SPORT_RULES, type Rule } from "@/lib/carnival/rules";
import { Bracket } from "./Bracket";
import { Crest, MatchRow } from "./shared";

/** Under a sport's own heading, cricket's one event needs a name of its own. */
const eventLabel = (e: EventMeta) => (e.category === "team" ? "Four-team knockout" : e.name);

type ViewProps = { data: Carnival; openEvent: (id: string) => void; openMatch: (m: Match) => void };

/* ── Home ───────────────────────────────────────────────── */

export function HomeView({ data, openEvent, openPoints }: ViewProps & { openPoints: () => void }) {
  return (
    <>
      <section className="sc-hero">
        <div className="sc-hero-in">
          <div className="sc-title">
            <h1>Sense Sports Carnival 2026</h1>
            <p>Friday, 18 December at The Majestine Sports. Four houses, four sports, ten events.</p>
          </div>
          <button type="button" className="sc-race" onClick={openPoints} aria-label="Open the points table">
            <Ranking data={data} />
            <span className="sc-more">Points table <ArrowRight aria-hidden="true" /></span>
          </button>
        </div>
      </section>

      <section className="sc-sports" aria-label="Events">
        {SPORTS.map((sport) => (
          <div key={sport.id} className={`sc-sport sc-on-${sport.id}`}>
            <h2>{sport.name}</h2>
            <p>{sport.format}</p>
            <p className="sc-when">{sport.when}</p>
            <ul>
              {eventsIn(sport.id).map((e) => {
                const stage = eventStage(data, e.id);
                const winner = podiumOf(data, e.id).gold?.house;
                return (
                  <li key={e.id}>
                    <button type="button" onClick={() => openEvent(e.id)}>
                      <span>
                        <b>{e.category === "team" ? eventLabel(e) : <>{e.short}<span className="sc-wide"> Doubles</span></>}</b>
                        {winner && <span className="sc-slim"><Crest house={winner} size={26} /> Won</span>}
                        <span className={cn(winner && "sc-wide")}>{stage.state === "live" && <span className="sc-live">Live</span>} {stage.text.replace("-final", "\u2011final")}</span>
                      </span>
                      <span className="sc-go"><span>View</span><ArrowRight aria-hidden="true" /></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>
    </>
  );
}

function Ranking({ data, medals }: { data: Carnival; medals?: boolean }) {
  return (
    <ol className={cn("sc-ranking", medals && "has-medals")}>
      {standingsOf(data).map((r) => (
        <li key={r.house.id}>
          <Crest house={r.house.id} size={medals ? 52 : 40} named />
          <span className="sc-rank-name">
            {r.house.name}
            {medals && <span>{r.points ? ordinal(r.rank) : "No medals yet"}</span>}
          </span>
          {medals && (
            <span className="sc-tally">
              {MEDALS.map((m) => <span key={m}><MedalMark medal={m} /><span className="sr-only">{m}</span>{r[m]}</span>)}
            </span>
          )}
          <span className="sc-num">{r.points}<span className="sr-only"> points</span></span>
        </li>
      ))}
    </ol>
  );
}
const ordinal = (n: number) => ["1st", "2nd", "3rd", "4th"][n - 1];
const MedalMark = ({ medal }: { medal: Medal }) => <MedalIcon className={`sc-medal is-${medal}`} aria-hidden="true" />;

/* ── Fixtures ───────────────────────────────────────────── */

export function FixturesView({ data, event, openEvent, openMatch }: ViewProps & { event: string }) {
  const [query, setQuery] = useState("");
  const meta = eventOf(event);
  const found = searchMatches(data.matches, query);
  const searching = query.trim().length >= 2;
  return (
    <div className="sc-page">
      <div className="sc-fix-head">
        <h1 className="sc-h1">Fixtures</h1>
        <label className="sc-search">
          <Search aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a player or house" aria-label="Find a player or house" autoComplete="off" />
          {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X aria-hidden="true" /></button>}
        </label>
      </div>

      {searching ? (
        <section aria-live="polite">
          <p className="sc-note">{found.length ? `${found.length} ${found.length === 1 ? "match" : "matches"} for “${query.trim()}”` : `No match has “${query.trim()}” in it. Check the spelling, or look again once the draws are out.`}</p>
          <div className="sc-rows is-grid">{found.map((m) => <MatchRow key={m.id} match={m} onOpen={openMatch} />)}</div>
        </section>
      ) : (
        <>
          <nav className="sc-sporttabs" aria-label="Sports">
            {SPORTS.map((s) => (
              <button key={s.id} type="button" className={`sc-on-${s.id}`} aria-pressed={s.id === meta.sport} onClick={() => openEvent(eventsIn(s.id).find((e) => e.category === meta.category)?.id ?? eventsIn(s.id)[0]!.id)}>{s.name}</button>
            ))}
          </nav>
          {meta.category !== "team" && (
            <nav className="sc-events" aria-label="Events">
              {eventsIn(meta.sport).map((e) => (
                <button key={e.id} type="button" aria-pressed={e.id === event} onClick={() => openEvent(e.id)}>{e.short}<span> Doubles</span></button>
              ))}
            </nav>
          )}
          <p className="sc-when">{sportOf(meta.sport).name}: {sportOf(meta.sport).when}</p>
          <EventDraw key={event} data={data} event={event} openMatch={openMatch} />
          <Rules sport={meta.sport} />
        </>
      )}
    </div>
  );
}

function EventDraw({ data, event, openMatch }: { data: Carnival; event: string; openMatch: (m: Match) => void }) {
  const list = data.matches.filter((m) => m.event === event);
  const third = list.filter((m) => m.bronze);
  const main = list.filter((m) => !m.bronze);
  if (!list.length) return <Entries data={data} event={event} />;
  return (
    <section aria-label={`${fullName(eventOf(event))} draw`}>
      {main.length > 0 && <Bracket matches={main} onOpen={openMatch} />}
      {third.length > 0 && (
        <div className="sc-third">
          <h2 className="sc-h2">For bronze</h2>
          {third.map((m) => <MatchRow key={m.id} match={m} onOpen={openMatch} />)}
        </div>
      )}
    </section>
  );
}

/** Before the draw is made: the pairs each house has put in. */
function Entries({ data, event }: { data: Carnival; event: string }) {
  const entries = data.entries.filter((e) => e.event === event);
  return (
    <section className="sc-entries">
      <h2 className="sc-h2">The draw is not out yet</h2>
      <p className="sc-note">{entries.length ? "These are the names each house has entered so far." : "It will show here as soon as it is made. Round 1 is house against house."}</p>
      {entries.length > 0 && (
        <div className="sc-entry-grid">
          {HOUSES.map((h) => {
            const mine = entries.filter((e) => e.house === h.id);
            return (
              <div key={h.id}>
                <h3><Crest house={h.id} size={28} named /> {h.name}</h3>
                <ul>{mine.length ? mine.map((e, i) => <li key={i}>{e.players.join(" & ")}</li>) : <li className="is-none">No entries yet</li>}</ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Rules({ sport }: { sport: SportId }) {
  const list = (rules: Rule[]) => <dl>{rules.map(([t, text], i) => <div key={i}><dt>{t}</dt><dd>{text}</dd></div>)}</dl>;
  return (
    <div className="sc-rules" key={sport}>
      <details><summary>{sportOf(sport).name} rules</summary>{list(SPORT_RULES[sport])}</details>
      <details><summary>General rules</summary>{list(GENERAL_RULES)}</details>
    </div>
  );
}

/* ── Points ─────────────────────────────────────────────── */

export function PointsView({ data, openEvent }: ViewProps) {
  const standings = standingsOf(data);
  const house = (id: string) => standings.find((s) => s.house.id === id)!;
  return (
    <div className="sc-page">
      <h1 className="sc-h1">Points table</h1>
      <p className="sc-note">In every event, gold is worth {POINTS.gold} points to the house, silver {POINTS.silver} and bronze {POINTS.bronze}.</p>
      <Ranking data={data} medals />
      <h2 className="sc-h2">Event by event</h2>
      <table className="sc-table">
        <thead>
          <tr>
            <th scope="col">Event</th>
            {HOUSES.map((h) => <th key={h.id} scope="col"><Crest house={h.id} size={32} named /><span>{h.name}</span></th>)}
          </tr>
        </thead>
        {SPORTS.map((sport) => (
          <tbody key={sport.id}>
            {sport.id !== "cricket" && <tr className="sc-table-sport"><th scope="rowgroup" colSpan={5}>{sport.name}</th></tr>}
            {eventsIn(sport.id).map((e) => {
              const pts = eventPoints(podiumOf(data, e.id));
              return (
                <tr key={e.id}>
                  <th scope="row"><button type="button" onClick={() => openEvent(e.id)}>{e.name}</button></th>
                  {HOUSES.map((h) => <td key={h.id} className={pts[h.id] ? undefined : "is-nil"}>{pts[h.id] ?? (Object.keys(pts).length ? 0 : "–")}</td>)}
                </tr>
              );
            })}
          </tbody>
        ))}
        <tfoot>
          <tr><th scope="row">Total</th>{HOUSES.map((h) => <td key={h.id}>{house(h.id).points}</td>)}</tr>
        </tfoot>
      </table>
      <p className="sc-note">The house with the most points across all {EVENTS.length} events lifts the Carnival trophy.</p>
    </div>
  );
}
