import { useEffect, useState } from "react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { eventOf, fullName, houseOf, slotRef, type Match } from "@/lib/carnival/model";
import { cn } from "@/lib/utils";
import { Crest, Scores, StatusTag, whenWhere } from "./shared";

/** Tap a match: full names, houses, time, court, score, and where the winner goes. */
export function MatchSheet({ match, all, onClose }: { match: Match | undefined; all: Match[]; onClose: () => void }) {
  // Keep the last match on screen while the sheet slides away.
  const [shown, setShown] = useState(match);
  useEffect(() => { if (match) setShown(match); }, [match]);
  const m = match ?? shown;
  if (!m) return null;
  const { sport } = eventOf(m.event);
  const next = all.find((x) => m.no !== undefined && eventOf(x.event).sport === sport && x.sides.some((s) => { const r = slotRef(s.label); return r?.wins && r.no === m.no; }));
  return (
    <Drawer open={Boolean(match)} onOpenChange={(o) => !o && onClose()} shouldScaleBackground={false}>
      <DrawerContent className="sc sc-sheet">
        <div className="sc-sheet-in">
          <DrawerTitle className="sc-h2">{m.round}</DrawerTitle>
          <DrawerDescription className="sc-sheet-sub">
            {[fullName(eventOf(m.event)), m.no && `M${m.no}`, whenWhere(m)].filter(Boolean).join(" · ")} <StatusTag match={m} />
          </DrawerDescription>
          {([0, 1] as const).map((i) => {
            const s = m.sides[i];
            return (
              <div key={i} className={cn("sc-sheet-side", m.winner === i + 1 && "is-won", m.winner === 2 - i && "is-lost")}>
                <Crest house={s.house} size={48} named />
                <div>
                  {s.players.length ? s.players.map((p) => <b key={p}>{p}</b>) : <b>{s.house ? houseOf(s.house).name : s.label}</b>}
                  {s.players.length > 0 && s.house && <span>{houseOf(s.house).name}</span>}
                </div>
                <Scores match={m} side={i} />
              </div>
            );
          })}
          {next && (
            <p className="sc-note">
              {m.winner ? "The winner went" : "The winner goes"} to the {next.round.toLowerCase()}{next.no ? `, M${next.no}` : ""}{whenWhere(next) && ` (${whenWhere(next)})`}.
            </p>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
