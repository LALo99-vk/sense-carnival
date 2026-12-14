import { useEffect, useState } from "react";

const START = Date.parse("2026-12-15T16:30:00+05:30");
// left open past the planned 6:30 finish in case the auction runs over
const END = Date.parse("2026-12-15T19:30:00+05:30");

const COPY = {
  soon: { title: "Player auction: Tuesday, 15 December, 4:30\u00a0PM", action: "Open the auction page" },
  live: { title: "The auction is live now", action: "Watch live" },
  done: { title: "The player auction is done", action: "See the squads" },
};

const phaseAt = (now: number) => (now < START ? "soon" : now < END ? "live" : "done");

export function AuctionBanner() {
  // same first render on server and browser; the clock is read after mounting
  const [phase, setPhase] = useState<keyof typeof COPY>("soon");
  useEffect(() => {
    const tick = () => setPhase(phaseAt(Date.now()));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  const { title, action } = COPY[phase];
  return (
    <a className="auction-bar" data-phase={phase} href="/auction/index.html">
      <span className="auction-bar-title">{title}</span>
      <span className="auction-bar-action">{action}</span>
    </a>
  );
}
