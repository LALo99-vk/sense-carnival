/**
 * Turns a saved registration into two images and stores them in Drive:
 *   - "Auction cards": the card on its own, PNG, 1200px wide (rounded corners transparent), for print or sharing
 *   - "TV auction cards": a 4K TV slide, JPEG 3840×2160: the card centred on the navy stage, for the auction screen
 * The card is captured from the same AuctionCard the player sees (off-screen, in their browser);
 * the TV slide is then painted on a canvas from that PNG, so Safari's layout quirks can't touch it.
 */
import { useEffect, useRef, useState } from "react";
import { getFontEmbedCSS, toPng } from "html-to-image";
import { AuctionCard, type Form } from "@/components/auction-card";
import { fetchCardPhoto, saveRegistrationCards } from "@/lib/submit-registration";
import athletiqLogo from "@/assets/athletiq-logo.png";

export type CardJob = { form: Form; phone: string; reference: string; hasPhoto: boolean };
export type CardResult = { ok: true; card: string; tv: string } | { ok: false; reason: string };

const CARD_WIDTH = 400; // CSS px; ×3 = 1200px PNG
const TV_W = 3840;
const TV_H = 2160;
const TV_CARD_H = 1880;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
}

async function imagesReady(root: HTMLElement) {
  await document.fonts.ready;
  const urls = [...root.querySelectorAll<HTMLElement>(".pcard-photo")].map((el) => el.style.backgroundImage.slice(5, -2).replace(/^"|"$/g, "")).filter(Boolean);
  await Promise.all(urls.map((url) => loadImage(url).then((img) => img.decode()).catch(() => undefined)));
}

/**
 * True once the photo is really in the capture: the photo area of a card without its photo
 * is a smooth navy gradient, so its brightness barely varies; a photo varies a lot.
 */
async function photoPainted(png: string) {
  const img = await loadImage(png);
  const canvas = document.createElement("canvas");
  canvas.width = 60;
  canvas.height = 100;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return true;
  ctx.drawImage(img, 0, 0, 60, 100);
  const values: number[] = [];
  for (let y = 8; y <= 42; y += 4) {
    for (let x = 12; x <= 48; x += 4) {
      const [r = 0, g = 0, b = 0] = ctx.getImageData(x, y, 1, 1).data;
      values.push(0.299 * r + 0.587 * g + 0.114 * b);
    }
  }
  const mean = values.reduce((a, v) => a + v, 0) / values.length;
  const spread = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
  return spread > 8;
}

/**
 * Safari paints images into the capture only after a pass or two, so keep capturing until
 * the photo shows (up to 6 passes). Without a photo, one warm-up and one real pass.
 */
export async function captureCard(card: HTMLElement, hasPhoto: boolean) {
  await imagesReady(card);
  const fontEmbedCSS = await getFontEmbedCSS(card);
  const options = { fontEmbedCSS, cacheBust: false, pixelRatio: 3 };
  await toPng(card, { ...options, pixelRatio: 1 });
  let png = await toPng(card, options);
  for (let pass = 2; hasPhoto && pass <= 6 && !(await photoPainted(png)); pass++) {
    await sleep(250 * pass);
    png = await toPng(card, options);
  }
  return png;
}

/** White version of a logo, drawn without ctx.filter (Safari has none). */
function whiteLogo(img: HTMLImageElement, height: number) {
  const width = Math.round((img.width / img.height) * height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, width, height);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  return canvas;
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  const withSpacing = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if (typeof withSpacing.letterSpacing === "string") {
    withSpacing.letterSpacing = `${spacing}px`;
    ctx.fillText(text, x, y);
    withSpacing.letterSpacing = "0px";
    return;
  }
  for (const char of text) {
    ctx.fillText(char, x, y);
    x += ctx.measureText(char).width + spacing;
  }
}

/** The 4K TV slide, painted on a canvas from the finished card PNG: same result in every browser. */
export async function paintTvSlide(cardPng: string) {
  const [card, logo] = await Promise.all([loadImage(cardPng), loadImage(athletiqLogo)]);
  await Promise.all([document.fonts.load('700 68px "Barlow Condensed"'), document.fonts.load('500 48px "Barlow"')]);
  const canvas = document.createElement("canvas");
  canvas.width = TV_W;
  canvas.height = TV_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");

  const base = ctx.createLinearGradient(0, 0, 0, TV_H);
  base.addColorStop(0, "#181a4a");
  base.addColorStop(0.6, "#13143b");
  base.addColorStop(1, "#0d0e2c");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, TV_W, TV_H);
  const glow = ctx.createRadialGradient(TV_W / 2, TV_H * 0.52, 0, TV_W / 2, TV_H * 0.52, TV_H * 0.8);
  glow.addColorStop(0, "rgba(117, 95, 240, 0.42)");
  glow.addColorStop(1, "rgba(117, 95, 240, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, TV_W, TV_H);

  const height = TV_CARD_H;
  const width = Math.round((card.width / card.height) * height);
  const x = Math.round((TV_W - width) / 2);
  const y = Math.round((TV_H - height) / 2);
  ctx.save();
  ctx.shadowColor = "rgba(180, 140, 255, 0.45)";
  ctx.shadowBlur = 90;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(card, x, y, width, height);
  ctx.restore();

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#f7e4a1";
  ctx.font = '700 68px "Barlow Condensed"';
  spaced(ctx, "SENSE SPORTS CARNIVAL 2026", 160, 196, 11);
  ctx.fillStyle = "#c5c6e4";
  ctx.font = '500 48px "Barlow"';
  ctx.fillText("Player auction · Tuesday, 8 December", 160, 270);

  const mark = whiteLogo(logo, 68);
  ctx.globalAlpha = 0.85;
  ctx.drawImage(mark, TV_W - 160 - mark.width, TV_H - 128 - mark.height);
  ctx.globalAlpha = 1;

  return canvas.toDataURL("image/jpeg", 0.95);
}

/** Off-screen card; calls onCaptured once the card PNG and the TV slide are drawn. */
function CardExport({ form, onCaptured, onFailed }: { form: Form; onCaptured: (images: { card: string; tv: string }) => void; onFailed: (reason: string) => void }) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cardRef.current) return;
    let cancelled = false;
    captureCard(cardRef.current, Boolean(form.photo))
      .then(async (card) => ({ card, tv: await paintTvSlide(card) }))
      .then((images) => !cancelled && onCaptured(images))
      .catch((error) => !cancelled && onFailed(error instanceof Error ? error.message : String(error)));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="export-root" aria-hidden="true">
      <div ref={cardRef} className="export-card" style={{ width: CARD_WIDTH }}>
        <AuctionCard form={form} final />
      </div>
    </div>
  );
}

/**
 * Draws and saves one player's card images. Silent for the player: their registration is
 * already saved; a missing card only leaves the sheet's card cells blank for the catch-up page.
 */
export function CardSaver({ job, onResult }: { job: CardJob; onResult?: (result: CardResult) => void }) {
  const [form, setForm] = useState<Form | null>(null);
  const [finished, setFinished] = useState(false);
  const done = useRef(false);

  function finish(result: CardResult) {
    if (done.current) return;
    done.current = true;
    setFinished(true);
    if (!result.ok) console.warn("[cards] not saved:", result.reason);
    onResult?.(result);
  }

  useEffect(() => {
    if (job.form.photo || !job.hasPhoto) {
      setForm(job.form);
      return;
    }
    // Re-submitted without a new photo: draw the card with the one already on file.
    fetchCardPhoto({ data: { phone: job.phone, reference: job.reference } })
      .then(({ photo }) => setForm({ ...job.form, photo }))
      .catch(() => setForm(job.form));
  }, [job]);

  async function upload(images: { card: string; tv: string }) {
    for (let attempt = 1; ; attempt++) {
      try {
        const links = await saveRegistrationCards({ data: { phone: job.phone, reference: job.reference, ...images } });
        return finish({ ok: true, ...links });
      } catch (error) {
        if (attempt >= 2) return finish({ ok: false, reason: error instanceof Error ? error.message : String(error) });
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }
  }

  if (!form || finished) return null;
  return <CardExport form={form} onCaptured={upload} onFailed={(reason) => finish({ ok: false, reason })} />;
}
