/**
 * Turns a saved registration into two images and stores them in Drive:
 *   - "Auction cards": the card on its own, PNG, 1200px wide (rounded corners transparent), for print or sharing
 *   - "TV auction cards": a 4K TV slide, JPEG 3840×2160: the card centred on the navy stage, for the auction screen
 * Both are drawn from the same AuctionCard the player sees, off-screen, in their browser.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getFontEmbedCSS, toJpeg, toPng } from "html-to-image";
import { AuctionCard, type Form } from "@/components/auction-card";
import { fetchCardPhoto, saveRegistrationCards } from "@/lib/submit-registration";
import athletiqLogo from "@/assets/athletiq-logo.png";

export type CardJob = { form: Form; phone: string; reference: string; hasPhoto: boolean };
export type CardResult = { ok: true; card: string; tv: string } | { ok: false; reason: string };

const CARD_WIDTH = 400; // CSS px; ×3 = 1200px PNG
const TV_W = 1920; // CSS px; ×2 = 3840×2160
const TV_H = 1080;
const TV_CARD_HEIGHT = 940;

async function imagesReady(root: HTMLElement) {
  await document.fonts.ready;
  const urls = [...root.querySelectorAll<HTMLElement>(".pcard-photo")].map((el) => el.style.backgroundImage.slice(5, -2)).filter(Boolean);
  await Promise.all([
    ...urls.map((url) => { const img = new Image(); img.src = url; return img.decode().catch(() => undefined); }),
    ...[...root.querySelectorAll("img")].map((img) => img.decode().catch(() => undefined)),
  ]);
}

async function capture(card: HTMLElement, tv: HTMLElement) {
  await imagesReady(tv);
  const fontEmbedCSS = await getFontEmbedCSS(card);
  const options = { fontEmbedCSS, cacheBust: false };
  // Safari only paints images into the capture from the second pass, so warm it up once.
  await toPng(card, { ...options, pixelRatio: 1 });
  const cardPng = await toPng(card, { ...options, pixelRatio: 3 });
  await toJpeg(tv, { ...options, pixelRatio: 0.5, width: TV_W, height: TV_H });
  const tvJpeg = await toJpeg(tv, { ...options, pixelRatio: 2, quality: 0.95, width: TV_W, height: TV_H, backgroundColor: "#13143b" });
  return { card: cardPng, tv: tvJpeg };
}

/** Off-screen card + TV slide; calls onCaptured once both images are drawn. */
function CardExport({ form, onCaptured, onFailed }: { form: Form; onCaptured: (images: { card: string; tv: string }) => void; onFailed: (reason: string) => void }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const tvRef = useRef<HTMLDivElement>(null);
  const tvCardRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useLayoutEffect(() => {
    const height = tvCardRef.current?.offsetHeight;
    if (height) setScale(TV_CARD_HEIGHT / height);
  }, []);

  useEffect(() => {
    if (!scale || !cardRef.current || !tvRef.current) return;
    let cancelled = false;
    capture(cardRef.current, tvRef.current)
      .then((images) => !cancelled && onCaptured(images))
      .catch((error) => !cancelled && onFailed(error instanceof Error ? error.message : String(error)));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale]);

  return (
    <div className="export-root" aria-hidden="true">
      <div ref={cardRef} className="export-card" style={{ width: CARD_WIDTH }}>
        <AuctionCard form={form} final />
      </div>
      <div ref={tvRef} className="export-tv" style={{ width: TV_W, height: TV_H }}>
        <div className="export-tv-head">
          <p>Sense Sports Carnival 2026</p>
          <span>Player auction · Tuesday, 8 December</span>
        </div>
        <div ref={tvCardRef} className="export-tv-card" style={{ width: CARD_WIDTH, transform: scale ? `scale(${scale})` : undefined }}>
          <AuctionCard form={form} final />
        </div>
        <img className="export-tv-logo" src={athletiqLogo} alt="" />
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
