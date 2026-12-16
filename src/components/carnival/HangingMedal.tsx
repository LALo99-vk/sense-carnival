import { useEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import { facesOf, Mint, REST, type Faces, type Strike } from "./medal";

type Body = { yaw: number; yawV: number; aim: number; swing: number; swingV: number; drop: number; dropV: number; tilt: number; light: [number, number]; lightTo: [number, number] };

export default function HangingMedal({ strike, event }: { strike: Strike; event: string }) {
  const hangRef = useRef<HTMLDivElement>(null);
  const swingRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const body = useRef<Body>({ yaw: REST.yaw, yawV: 0, aim: 0, swing: 0, swingV: 0, drop: -1.15, dropV: 0, tilt: REST.tilt, light: [0, 0], lightTo: [0, 0] });
  const shown = useRef<{ strike: Strike; faces: Faces; event: string } | null>(null);
  const next = useRef<{ strike: Strike; faces: Faces; event: string; from: number } | null>(null);
  const grip = useRef<{ x: number; moved: number } | null>(null);
  const frame = useRef(0);
  const wake = useRef<() => void>(() => undefined);
  const [mint, setMint] = useState<Mint | null>(null);
  useEffect(() => {
    // Engrave first, then wake the graphics: the other way round, the engraving waits on it and the page freezes.
    let mine: Mint | undefined;
    let off = false;
    void facesOf(strike).then(() => {
      if (off) return;
      const m = (mine = new Mint(canvasRef.current!, () => { setMint(m); wake.current(); }));
    });
    return () => { off = true; mine?.free(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!mint || !canvas) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let last = 0;
    // Always sharp. Only a device that cannot keep up drops detail, and only while the medal spins too fast to read.
    let detail = 1;
    let slow = 0;
    let onScreen = true;
    const fit = (blurred: boolean) => {
      const full = Math.min(canvas.clientWidth * Math.min(devicePixelRatio, 2), 1200);
      const px = Math.round(blurred ? full * detail : full);
      if (px && canvas.width !== px) canvas.width = canvas.height = px;
    };
    const tick = (now: number) => {
      const b = body.current;
      const gap = now - last;
      const dt = Math.min(0.032, gap / 1000 || 0.016);
      slow = gap > 45 && gap < 400 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 8 && detail > 0.5) { detail -= 0.25; slow = 0; }
      last = now;
      const change = next.current;
      if (change && (calm.matches || !shown.current)) {
        shown.current = change;
        next.current = null;
        b.yaw = b.aim + REST.yaw;
        if (calm.matches) { b.drop = b.swing = 0; } else { b.drop = -1.15; b.swingV = 1.1; b.yawV = 7; }
      } else if (change && change.event !== shown.current!.event) {
        // a different event: this medal is lifted away and the next one drops in, swinging
        b.dropV = 0;
        b.drop -= dt * (1.5 + Math.abs(b.drop) * 9);
        if (b.drop < -1.15) { shown.current = change; next.current = null; b.swing = -0.05; b.swingV = 1.1; b.yaw = b.aim - 2.6; b.yawV = 3; }
      } else if (change && Math.abs(b.yaw - change.from) > Math.PI / 2) {
        // same event, other metal: swap while the medal is edge-on
        shown.current = change;
        next.current = null;
      }
      if (!next.current || next.current.event === shown.current?.event) {
        b.dropV += (-130 * b.drop - 19 * b.dropV) * dt;
        b.drop += b.dropV * dt;
      }
      b.swingV += (-26 * b.swing - 2.8 * b.swingV) * dt;
      b.swing += b.swingV * dt;
      if (!grip.current) {
        b.yawV += (-30 * (b.yaw - b.aim - REST.yaw) - 5.2 * b.yawV) * dt;
        b.yaw += b.yawV * dt;
      }
      for (const i of [0, 1] as const) b.light[i] += (b.lightTo[i] - b.light[i]) * Math.min(1, dt * 7);
      swingRef.current!.style.transform = `translateY(${(b.drop * 100).toFixed(2)}%) rotate(${b.swing.toFixed(4)}rad)`;
      shadeRef.current!.style.transform = `scaleX(${(0.22 + 0.78 * Math.abs(Math.cos(b.yaw))).toFixed(3)})`;
      const still = !next.current && !grip.current && Math.abs(b.dropV) + Math.abs(b.drop) + Math.abs(b.swing) + Math.abs(b.swingV) + Math.abs(b.yawV) + Math.abs(b.yaw - b.aim - REST.yaw) < 0.01 && Math.abs(b.light[0] - b.lightTo[0]) + Math.abs(b.light[1] - b.lightTo[1]) < 0.002;
      fit(Math.abs(b.yawV) > 2.5);
      if (shown.current) mint.render(shown.current.strike, shown.current.faces, { yaw: b.yaw + b.light[0] * 0.35, tilt: b.tilt - b.light[1] * 0.3, light: b.light });
      frame.current = still || !onScreen ? 0 : requestAnimationFrame(tick);
    };
    wake.current = () => { if (!frame.current && onScreen) { last = performance.now(); frame.current = requestAnimationFrame(tick); } };
    const resize = new ResizeObserver(() => wake.current());
    resize.observe(canvas);
    // Nothing is drawn while the medal is scrolled out of sight.
    const seen = new IntersectionObserver(([e]) => { onScreen = e!.isIntersecting; wake.current(); });
    seen.observe(hangRef.current!);
    return () => { resize.disconnect(); seen.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; wake.current = () => undefined; };
  }, [mint]);

  useEffect(() => {
    if (!mint) return;
    let off = false;
    void facesOf(strike).then((f) => {
      if (off) return;
      const b = body.current;
      const same = shown.current?.event === event;
      next.current = { strike, faces: f, event, from: b.yaw };
      if (same) { b.aim = Math.round(b.aim / (2 * Math.PI)) * 2 * Math.PI + 2 * Math.PI; b.yawV += 5; b.swingV += 0.25; } else b.aim = Math.round(b.aim / (2 * Math.PI)) * 2 * Math.PI;
      wake.current();
    });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mint, strike.key, event]);

  const flip = () => {
    const b = body.current;
    b.aim += Math.PI;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) b.yaw = b.aim + REST.yaw;
    else { b.yawV += 5; b.swingV += 0.2; }
    wake.current();
  };

  return (
    <div
      ref={hangRef}
      className="sc-hang"
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || grip.current) return;
        const r = e.currentTarget.getBoundingClientRect();
        body.current.lightTo = [((e.clientX - r.left) / r.width - 0.5) * 0.9, (0.5 - (e.clientY - r.top) / r.height) * 0.6];
        wake.current();
      }}
      onPointerLeave={() => { body.current.lightTo = [0, 0]; wake.current(); }}
    >
      <div ref={swingRef} className="sc-swing">
        <button
          type="button"
          className="sc-medal-face"
          aria-label="Turn the medal over"
          onClick={(e) => { if (e.detail === 0) flip(); }}
          onPointerDown={(e) => { grip.current = { x: e.clientX, moved: 0 }; e.currentTarget.setPointerCapture(e.pointerId); body.current.yawV = 0; wake.current(); }}
          onPointerMove={(e) => {
            const g = grip.current;
            if (!g) return;
            const dx = e.clientX - g.x;
            const b = body.current;
            g.x = e.clientX;
            g.moved += Math.abs(dx);
            b.yaw += dx * 0.011;
            b.yawV = b.yawV * 0.6 + dx * 0.011 * 60 * 0.4;
            b.swingV -= dx * 0.0012;
          }}
          onPointerUp={() => {
            const g = grip.current;
            grip.current = null;
            if (!g) return;
            if (g.moved < 6) return flip();
            const b = body.current;
            // come to rest on whichever face the spin was heading for
            b.yawV = Math.max(-26, Math.min(26, b.yawV));
            b.aim = Math.round((b.yaw + b.yawV * 0.28) / Math.PI) * Math.PI;
            wake.current();
          }}
          onPointerCancel={() => { grip.current = null; const b = body.current; b.aim = Math.round(b.yaw / Math.PI) * Math.PI; wake.current(); }}
        >
          <span ref={shadeRef} className="sc-shade" />
          <canvas ref={canvasRef} aria-hidden="true" />
        </button>
        <Ribbon />
      </div>
      <p className="sc-hint"><RotateCw aria-hidden="true" /> Drag to spin, tap to turn over</p>
    </div>
  );
}

/** Two lengths of ribbon in the sport's colour, meeting at the medal's ring. */
function Ribbon() {
  const strand = (
    <>
      <rect x="-44" y="-700" width="88" height="712" fill="var(--sport)" />
      <rect x="-44" y="-700" width="9" height="712" fill="var(--sc-paper)" />
      <rect x="35" y="-700" width="9" height="712" fill="var(--sc-paper)" />
    </>
  );
  return (
    <svg className="sc-ribbon" viewBox="-200 -600 400 620" aria-hidden="true">
      <defs>
        <linearGradient id="sc-fold" x1="0" y1="0" x2="0" y2="1"><stop offset="0.91" stopColor="#13143b" stopOpacity="0" /><stop offset="1" stopColor="#13143b" stopOpacity="0.4" /></linearGradient>
        <clipPath id="sc-knot"><path d="M-400 -700H400V-60L22 4Q0 16 -22 4L-400 -60Z" /></clipPath>
      </defs>
      <g clipPath="url(#sc-knot)">
        <g transform="rotate(17)">{strand}<rect x="-44" y="-700" width="88" height="712" fill="#13143b" opacity="0.28" /></g>
        <g transform="rotate(-17)">
          {strand}
          <rect x="-44" y="-700" width="88" height="712" fill="url(#sc-fold)" />
        </g>
      </g>
    </svg>
  );
}
