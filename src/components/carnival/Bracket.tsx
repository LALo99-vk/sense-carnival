import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { isKnown, sideText, slotRef, type Match, type Side } from "@/lib/carnival/model";
import { Crest, SideLine, StatusTag, courtOf } from "./shared";

/*
 * A knockout draw that works on a phone (from the EY pickleball site): the
 * round in focus is a full column, the next peeks in from the right, and lines
 * show where each winner goes. Swipe or tap a round to move along. Wider
 * screens show more rounds with the same mechanism.
 */
const H = 98; // tile
const META = 28; // match number and court line
const ROW = 35; // one side
const G = 14; // between tiles
const GAP = 32; // between rounds
const CHAMP = 80;
const rowCenter = (slot: number) => META + ROW * slot + ROW / 2;

type Tree = { cols: Match[][]; feeders: Map<string, (Match | undefined)[]>; parent: Map<string, Match> };

const sameSide = (a: Side, b: Side) => isKnown(a) && sideText(a) === sideText(b) && a.house === b.house;

function buildTree(list: Match[]): Tree {
  const sizes = [...new Set(list.map((m) => m.size))].sort((a, b) => b - a);
  const col = (m: Match) => sizes.indexOf(m.size);
  const feeders = new Map<string, (Match | undefined)[]>();
  for (const m of list) {
    feeders.set(
      m.id,
      m.sides.map((s) => {
        const ref = slotRef(s.label);
        // Once someone types the winner's name over "Winner Match 3", find the earlier match that side won.
        const f = ref?.wins
          ? list.find((x) => x.no === ref.no)
          : list.find((x) => col(x) === col(m) - 1 && x.winner !== 0 && sameSide(x.sides[x.winner - 1]!, s));
        return f && col(f) < col(m) ? f : undefined;
      }),
    );
  }
  const byCol = sizes.map((s) => list.filter((m) => m.size === s).sort((a, b) => (a.no ?? 0) - (b.no ?? 0)));
  // No links typed in the sheet at all: pair the matches in order.
  if (![...feeders.values()].flat().some(Boolean)) {
    byCol.forEach((ms, c) => {
      const prev = byCol[c - 1];
      if (prev?.length === ms.length * 2) ms.forEach((m, i) => feeders.set(m.id, [prev[2 * i], prev[2 * i + 1]]));
    });
  }
  const parent = new Map<string, Match>();
  for (const m of list) for (const f of feeders.get(m.id)!) if (f) parent.set(f.id, m);
  // Walk down from the final, so each round lists its matches top to bottom.
  const cols: Match[][] = sizes.map(() => []);
  const seen = new Set<string>();
  const visit = (m: Match) => {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    cols[col(m)]!.push(m);
    for (const f of feeders.get(m.id)!) if (f) visit(f);
  };
  for (const ms of [...byCol].reverse()) ms.forEach(visit);
  return { cols, feeders, parent };
}

/** Top of every tile with round `base` in focus. */
function layout(t: Tree, base: number): Map<string, number> {
  const top = new Map<string, number>();
  t.cols[base]?.forEach((m, i) => top.set(m.id, i * (H + G)));
  for (let c = base + 1; c < t.cols.length; c++) {
    let floor = 0;
    for (const m of t.cols[c]!) {
      const ys = t.feeders.get(m.id)!.flatMap((f, slot) => {
        const y = f && top.get(f.id);
        return y === undefined ? [] : [y + H / 2 - rowCenter(slot)];
      });
      const y = Math.max(floor, ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : floor);
      top.set(m.id, y);
      floor = y + H + G;
    }
  }
  for (let c = base - 1; c >= 0; c--) for (const m of t.cols[c]!) top.set(m.id, top.get(t.parent.get(m.id)?.id ?? "") ?? 0);
  return top;
}

/** In a tile, pairs go by first names and the longest house name is shortened. The full names are one tap away. */
const tileName = (s: Side) => (!s.players.length && s.house === "strikers" ? "Savage Strikers" : s.players.length > 1 ? s.players.map((p) => p.split(" ").find((w) => w.length > 2) ?? p).join(" & ") : sideText(s));

export function Bracket({ matches, onOpen }: { matches: Match[]; onOpen: (m: Match) => void }) {
  const tree = useMemo(() => buildTree(matches), [matches]);
  const n = tree.cols.length;
  const [picked, setPicked] = useState<number | null>(null);
  const firstOpen = tree.cols.findIndex((c) => c.some((m) => m.status === "live" || m.status === "upcoming"));
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(350);
  // The server draws the phone width; don't animate the jump to the real one.
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    const t = setTimeout(() => setReady(true), 100);
    return () => {
      clearTimeout(t);
      ro.disconnect();
    };
  }, []);

  // Wide enough for the whole draw (and the winner): show it all, spread across the page.
  const fitsAll = width >= (n + 1) * 190 + n * GAP;
  const base = fitsAll ? 0 : Math.min(picked ?? Math.max(0, Math.min(firstOpen < 0 ? n - 1 : firstOpen, n - 2)), n - 1);
  const colW = Math.floor(fitsAll ? Math.min(290, (width - n * GAP) / (n + 1)) : Math.min(270, Math.max(212, (width - GAP) * 0.7)));
  const x = (c: number) => (c - base) * (colW + GAP);
  const top = useMemo(() => layout(tree, base), [tree, base]);

  const final = tree.cols[n - 1]?.[0];
  const champion = final?.winner ? final.sides[final.winner - 1] : undefined;
  const champTop = final ? top.get(final.id)! + (H - CHAMP) / 2 : 0;
  let height = H;
  for (const col of tree.cols.slice(base)) for (const m of col) height = Math.max(height, top.get(m.id)! + H);

  const go = (c: number) => setPicked(Math.max(0, Math.min(n - 1, c)));
  const touch = useRef<{ x: number; y: number } | null>(null);

  return (
    <div>
      {!fitsAll && n > 1 && (
        <div className="sc-rounds">
          <button type="button" className="sc-round-step" onClick={() => go(base - 1)} disabled={base === 0} aria-label="Previous round"><ChevronLeft aria-hidden="true" /></button>
          <div className="sc-round-list">
            {tree.cols.map((c, i) => (
              <button key={i} type="button" aria-pressed={i === base} onClick={() => go(i)}>{c[0]!.round}</button>
            ))}
          </div>
          <button type="button" className="sc-round-step" onClick={() => go(base + 1)} disabled={base >= n - 1} aria-label="Next round"><ChevronRight aria-hidden="true" /></button>
        </div>
      )}
      {fitsAll && (
        <div className="sc-round-heads" aria-hidden="true">
          {tree.cols.map((c, i) => <span key={i} style={{ width: colW, marginRight: GAP }}>{c[0]!.round}</span>)}
          <span style={{ width: colW }}>Gold</span>
        </div>
      )}
      <div
        ref={box}
        className={cn("sc-bracket", ready && "is-ready")}
        style={{ height: height + 4 }}
        onTouchStart={(e) => (touch.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY })}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          if (!s || fitsAll) return;
          const dx = e.changedTouches[0]!.clientX - s.x;
          const dy = e.changedTouches[0]!.clientY - s.y;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) go(base + (dx < 0 ? 1 : -1));
        }}
      >
        {tree.cols.flatMap((col, c) =>
          col.flatMap((m) =>
            tree.feeders.get(m.id)!.map((f, slot) =>
              f ? (
                <Elbow key={`${f.id}>${m.id}`} x1={x(c - 1) + colW} y1={top.get(f.id)! + H / 2} x2={x(c)} y2={top.get(m.id)! + rowCenter(slot)} on={f.winner !== 0} hidden={c - 1 < base} />
              ) : null,
            ),
          ),
        )}
        {final && <Elbow x1={x(n - 1) + colW} y1={top.get(final.id)! + H / 2} x2={x(n)} y2={champTop + CHAMP / 2} on={Boolean(champion)} hidden={false} />}
        {tree.cols.flatMap((col, c) =>
          col.map((m) => (
            <button
              key={m.id}
              type="button"
              className={cn("sc-tile sc-move", m.status === "live" && "is-live")}
              style={{ left: x(c), top: top.get(m.id), width: colW, height: H, opacity: c < base ? 0 : 1, pointerEvents: c < base ? "none" : undefined }}
              tabIndex={c < base ? -1 : 0}
              aria-hidden={c < base || undefined}
              onClick={() => onOpen(m)}
            >
              <span className="sc-tile-head">
                {m.no !== undefined && <b>M{m.no}</b>}
                <span>{courtOf(m)}</span>
                <StatusTag match={m} />
              </span>
              <SideLine match={m} side={0} crest={22} text={tileName} />
              <SideLine match={m} side={1} crest={22} text={tileName} />
            </button>
          )),
        )}
        {final && (
          <div className={cn("sc-champ sc-move", champion && "is-won")} style={{ left: x(n), top: champTop, width: colW, height: CHAMP }}>
            {champion ? <Crest house={champion.house} size={40} named /> : <Trophy aria-hidden="true" />}
            {champion ? (
              <span className="sc-champ-text">
                <small>Champions</small>
                <span>{sideText(champion)}</span>
              </span>
            ) : (
              <span>Winner of the final</span>
            )}
            {champion && <Trophy className="sc-champ-cup" aria-hidden="true" />}
          </div>
        )}
      </div>
    </div>
  );
}

function Elbow({ x1, y1, x2, y2, on, hidden }: { x1: number; y1: number; x2: number; y2: number; on: boolean; hidden: boolean }) {
  const xm = x1 + (x2 - x1) / 2;
  const w = 2;
  const down = y2 >= y1;
  const line = { borderColor: on ? "var(--sc-ink)" : "var(--sc-rule)", opacity: hidden ? 0 : 1 };
  return (
    <>
      <span aria-hidden="true" className="sc-move sc-elbow" style={{ ...line, left: x1, top: Math.min(y1, y2) - w / 2, width: xm - x1, height: Math.abs(y2 - y1) + w, borderRightWidth: w, [down ? "borderTopWidth" : "borderBottomWidth"]: w }} />
      <span aria-hidden="true" className="sc-move sc-elbow" style={{ ...line, left: xm - w / 2, top: y2 - w / 2, width: x2 - xm + w / 2, height: 0, borderTopWidth: w }} />
    </>
  );
}
