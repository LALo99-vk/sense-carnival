import { lazy, Suspense, useState } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  EVENTS, MEDALS, POINTS, SPORTS, eventOf, eventStage, eventsIn, fullName, houseOf, podiumOf, sportOf,
  type Carnival, type Medal,
} from "@/lib/carnival/model";
import type { Strike } from "./medal";
import { Crest, markOf } from "./shared";

/** The 3D medal is only downloaded by people who open this tab. */
const HangingMedal = lazy(() => import("./HangingMedal"));

/** What gets struck on one medal. `key` changes only when the medal itself would. */
function strikeOf(data: Carnival, event: string, medal: Medal): Strike {
  const meta = eventOf(event);
  const w = podiumOf(data, event)[medal];
  const rim = w ? (w.players.length ? w.players.join(" & ") : w.house ? houseOf(w.house).name : "") : "";
  const back = [...(meta.category === "team" ? ["Cricket"] : [sportOf(meta.sport).name, meta.name]), { gold: "Gold", silver: "Silver", bronze: "Bronze" }[medal]];
  return { key: [event, medal, rim, w?.house].join("|"), medal, won: Boolean(w), rim, event: fullName(meta), emblem: w?.house && markOf(w.house), back };
}

/** Open on the event decided last, so the newest champions greet you. */
function newest(data: Carnival) {
  const won = EVENTS.filter((e) => podiumOf(data, e.id).gold);
  const ended = (id: string) => data.matches.find((m) => m.event === id && m.size === 2 && !m.bronze)?.minutes ?? 0;
  return (won.sort((a, b) => ended(b.id) - ended(a.id))[0] ?? EVENTS[0]!).id;
}

export function WinnersView({ data, openEvent }: { data: Carnival; openEvent: (id: string) => void }) {
  const [event, setEvent] = useState(() => newest(data));
  const [medal, setMedal] = useState<Medal>("gold");

  const meta = eventOf(event);
  const podium = podiumOf(data, event);
  const stage = eventStage(data, event);
  const pick = (id: string) => {
    setEvent(id);
    setMedal("gold");
  };

  return (
    <div className="sc-hall">
      <h1 className="sr-only">Winners</h1>
      {/* Wide screens show all ten events; phones show the sports, then the events of the open one. */}
      <nav className="sc-pick" aria-label="Choose an event">
        {SPORTS.map((sport) => {
          const open = sport.id === meta.sport;
          const events = eventsIn(sport.id);
          return (
            <div key={sport.id} className={cn(`sc-on-${sport.id}`, open && "is-open")}>
              <button type="button" className="sc-pick-sport" aria-pressed={open} onClick={() => open || pick((events.find((e) => e.category === meta.category) ?? events[0]!).id)}>{sport.name}</button>
              <div className={cn("sc-pick-events", events.length === 1 && "is-single")}>
                {events.map((e) => {
                  const gold = podiumOf(data, e.id).gold;
                  return (
                    <button key={e.id} type="button" className={cn(gold && "is-won")} aria-pressed={e.id === event} aria-label={`${fullName(e)}${gold ? ", won" : ""}`} onClick={() => pick(e.id)}>
                      {gold?.house && <Crest house={gold.house} size={24} named />}
                      {e.short}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
      <section className={`sc-stage sc-on-${meta.sport}`} aria-label={fullName(meta)}>
        <Suspense fallback={<div className="sc-hang" />}><HangingMedal strike={strikeOf(data, event, medal)} event={event} /></Suspense>
        <div className="sc-cite">
          <h2>{fullName(meta)}</h2>
          <ol aria-live="polite">
            {MEDALS.map((m) => {
              const w = podium[m];
              return (
                <li key={m} className={`is-${m}`}>
                  <button type="button" aria-pressed={medal === m} onClick={() => setMedal(m)}>
                    <Crest house={w?.house} size={m === "gold" ? 64 : 44} named />
                    <span className="sc-cite-who">
                      {w ? (
                        <>
                          <b>{w.players.length ? w.players.join(" & ") : w.house && houseOf(w.house).name}</b>
                          <span><i>{m}</i>{w.players.length > 0 && w.house && houseOf(w.house).name}<span>+{POINTS[m]} points</span></span>
                        </>
                      ) : (
                        <>
                          <b>{m === "gold" ? "Still to be won" : "To be decided"}</b>
                          <span><i>{m}</i>{m === "gold" ? `${stage.state === "live" ? "Live now: " : ""}${stage.text}` : `${POINTS[m]} points`}</span>
                        </>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <button type="button" className="sc-cite-draw" onClick={() => openEvent(event)}>See the draw <ArrowRight aria-hidden="true" /></button>
        </div>
      </section>
    </div>
  );
}
