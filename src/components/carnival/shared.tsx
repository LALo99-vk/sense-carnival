import wolves from "@/assets/houses/mark-wolves.webp";
import diggers from "@/assets/houses/mark-diggers.webp";
import strikers from "@/assets/houses/mark-strikers.webp";
import kings from "@/assets/houses/mark-kings.webp";
import { cn } from "@/lib/utils";
import { clockLabel, eventOf, fullName, houseOf, isKnown, sideText, type HouseId, type Match, type Side } from "@/lib/carnival/model";

const MARKS: Record<HouseId, string> = { wolves, diggers, strikers, kings };
export const markOf = (house: HouseId) => MARKS[house];

/** The house emblem. Decorative when the house name is printed next to it. */
export function Crest({ house, size = 24, named }: { house: HouseId | undefined; size?: number; named?: boolean }) {
  if (!house) return <span className="sc-crest is-empty" style={{ width: size, height: size }} aria-hidden="true" />;
  const { name } = houseOf(house);
  return <img className="sc-crest" src={MARKS[house]} alt={named ? "" : name} title={name} width={size} height={size} />;
}

export const whenWhere = (m: Match) =>
  [m.minutes !== undefined ? clockLabel(m.minutes) : m.time, m.court && (/^\d+$/.test(m.court) ? `Court ${m.court}` : m.court)].filter(Boolean).join(" · ");

export function StatusTag({ match }: { match: Match }) {
  if (match.status === "live") return <span className="sc-live">Live</span>;
  if (match.status === "cancelled") return <span className="sc-tag">Cancelled</span>;
  if (match.walkover && match.sides.every((s) => s.label !== "Bye")) return <span className="sc-tag">Walkover</span>;
  return null;
}

/** Game scores for one side; the games it won are in full ink. */
export function Scores({ match, side, className }: { match: Match; side: 0 | 1; className?: string }) {
  const mine = match.scores[side];
  const theirs = match.scores[1 - side]!;
  if (!mine.length) return null;
  return (
    <span className={cn("sc-scores", className)}>
      {mine.map((v, i) => (
        <span key={i} className={parseInt(v, 10) > (parseInt(theirs[i] ?? "0", 10) || 0) ? "is-up" : undefined}>{v}</span>
      ))}
    </span>
  );
}

export function SideLine({ match, side, crest = 24, text }: { match: Match; side: 0 | 1; crest?: number; text?: (s: Side) => string }) {
  const s = match.sides[side];
  return (
    <span className={cn("sc-side", !isKnown(s) && "is-open", match.winner === side + 1 && "is-won", match.winner === 2 - side && "is-lost")}>
      <Crest house={s.house} size={crest} named={!s.players.length} />
      <span className="sc-side-name">{(text ?? sideText)(s)}</span>
      <Scores match={match} side={side} />
    </span>
  );
}

/** A match as a row in a list: used for "on now", "up next" and search results. */
export function MatchRow({ match, onOpen }: { match: Match; onOpen: (m: Match) => void }) {
  const event = eventOf(match.event);
  return (
    <button type="button" className="sc-row" onClick={() => onOpen(match)}>
      <span className="sc-row-head">
        <b>{fullName(event)}</b>
        <span>{match.round}</span>
        <StatusTag match={match} />
      </span>
      <SideLine match={match} side={0} />
      <SideLine match={match} side={1} />
      {whenWhere(match) && <span className="sc-row-when">{whenWhere(match)}</span>}
    </button>
  );
}
