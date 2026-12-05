import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Camera, Check, ClipboardCheck, Download, LoaderCircle, Share2 } from "lucide-react";
import { CRICKET_ROLES, EMAIL_DOMAIN, FUN_FACT_MAX, GENDERS, JERSEY_SIZES, RATINGS, SPORTS, registrationSchema } from "@/lib/registration";
import { AuctionCard, type Form } from "@/components/auction-card";
import { CardSaver, type CardJob } from "@/components/card-export";
import { REGISTRATION_CLOSED, submitRegistration, uploadRegistrationPhoto } from "@/lib/submit-registration";
import senseLogo from "@/assets/sense-logo.jpg";
import athletiqLogo from "@/assets/athletiq-logo.png";

type Errors = Partial<Record<keyof Form, string>>;
type Saved = { lot: string; action: "new" | "updated"; reference: string; savedAt: string; hasPhoto: boolean };

const EMPTY: Form = { fullName: "", phone: "", email: "", gender: "", jerseySize: "", badminton: "", tableTennis: "", pickleball: "", cricket: "", cricketRole: "", funFact: "", photo: "" };
const FIELD_ORDER: (keyof Form)[] = ["fullName", "phone", "email", "gender", "jerseySize", "photo", "badminton", "tableTennis", "pickleball", "cricket", "cricketRole", "funFact"];

/** The story image as a file, made ahead of time: iPhones only open the share menu if it's called straight from the tap. */
function storyFile(dataUrl: string, name: string) {
  const [head = "", body = ""] = dataUrl.split(",");
  const mime = /:(.*?);/.exec(head)?.[1] ?? "image/jpeg";
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "player";
  return new File([bytes], `sense-carnival-${slug}.jpg`, { type: mime });
}

function canShareFile(file: File) {
  return typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Longest side 2048px, JPEG 0.9: sharp enough for the 4K TV slide; a 4–8 MB phone photo becomes ~0.5–1 MB. */
async function resizePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.9);
}

type RequiredKey = Exclude<keyof Form, "photo">;
const REQUIRED: RequiredKey[] = ["fullName", "phone", "email", "gender", "jerseySize", "badminton", "tableTennis", "pickleball", "cricket", "cricketRole", "funFact"];
const LABELS: Record<RequiredKey, string> = {
  fullName: "Full name", phone: "Phone number", email: "Email ID", gender: "Gender", jerseySize: "Jersey size",
  badminton: "Badminton", tableTennis: "Table tennis", pickleball: "Pickleball", cricket: "Cricket", cricketRole: "Cricket role", funFact: "Fun fact",
};
/** A field counts as done only once its answer would pass the real check. */
const isDone = (form: Form, key: RequiredKey) => registrationSchema.shape[key].safeParse(form[key]).success;

/** One numbered section with its title and a short note. */
function Section({ n, title, note, children }: { n: number; title: string; note: string; children: ReactNode }) {
  return (
    <section className="regsec" aria-labelledby={`sec-${n}`}>
      <header className="regsec-head">
        <span className="regsec-num" aria-hidden="true">{n}</span>
        <div className="regsec-title">
          <h3 id={`sec-${n}`}>{title}</h3>
          <p>{note}</p>
        </div>
      </header>
      <div className="regsec-body">{children}</div>
    </section>
  );
}

function Field({ id, label, hint, error, optional, children }: { id: string; label: string; hint?: string; error: string | undefined; optional?: boolean; children: ReactNode }) {
  return (
    <div className={error ? "field has-error" : "field"} id={`field-${id}`}>
      <label htmlFor={id}>
        {label}{optional ? <small> (optional)</small> : <span className="req" aria-hidden="true">*</span>}
        {hint && <small> · {hint}</small>}
      </label>
      {children}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

function Choices({ name, label, options, value, error, onPick, tone, display }: {
  name: string; label: string; options: readonly string[]; value: string; error: string | undefined;
  onPick: (value: string) => void; tone?: string; display?: (option: string) => string;
}) {
  return (
    <fieldset className={`choices${tone ? ` tone-${tone}` : ""}${error ? " has-error" : ""}`} id={`field-${name}`}>
      <legend>{label}<span className="req" aria-hidden="true">*</span></legend>
      <div className="choices-row">
        {options.map((option) => (
          <label key={option} className="choice">
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onPick(option)} />
            <span>{display ? display(option) : option}</span>
          </label>
        ))}
      </div>
      {tone && <div className="scale-ends" aria-hidden="true"><span>Beginner</span><span>Pro</span></div>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
  );
}

/** One sport: a single row of 1–5 plus NA (doesn't play). */
function Rating({ name, label, value, error, onPick }: {
  name: string; label: string; value: string; error: string | undefined; onPick: (value: string) => void;
}) {
  return (
    <div className={error ? "rating has-error" : "rating"} id={`field-${name}`} role="radiogroup" aria-labelledby={`${name}-label`}>
      <p className="rating-name" id={`${name}-label`}>{label}<span className="req" aria-hidden="true">*</span></p>
      <div className="seg">
        {RATINGS.map((option) => (
          <label key={option} className={option === "NA" ? "seg-opt is-na" : "seg-opt"}>
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onPick(option)} aria-label={option === "NA" ? "Don't play" : `${option} out of 5`} />
            <span>{option}</span>
          </label>
        ))}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

export function AuctionCardForm() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved>();
  const [cardJob, setCardJob] = useState<CardJob>();
  // The share/download image: undefined while it's being drawn, null if it couldn't be.
  const [story, setStory] = useState<File | null>();
  const [failure, setFailure] = useState<string>();
  const [nudge, setNudge] = useState(0);
  // The confirmation is its own screen; start it (and the form, on the way back) from the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [saved]);

  function update<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
    setNudge((n) => n + 1);
  }

  // The photo goes to Drive as soon as it's picked (the slowest step), so Submit only waits for the sheet.
  const photoUpload = useRef<{ photo: string; id: Promise<string> } | null>(null);
  function startUpload(photo: string) {
    const id = uploadRegistrationPhoto({ data: { photo } }).then((result) => result.photoId);
    id.catch(() => undefined);
    photoUpload.current = { photo, id };
    return id;
  }
  async function uploadedPhotoId(photo: string) {
    const pending = photoUpload.current;
    if (pending && pending.photo === photo) {
      try {
        return await pending.id;
      } catch {
        // fall through: one fresh attempt
      }
    }
    return startUpload(photo);
  }

  async function pickPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPhotoBusy(true);
    try {
      const photo = await resizePhoto(file);
      update("photo", photo);
      startUpload(photo);
    } catch {
      setErrors((current) => ({ ...current, photo: "Couldn't read that photo. Try a JPG or PNG." }));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setFailure(undefined);
    const result = registrationSchema.safeParse(form);
    if (!result.success) {
      const next: Errors = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof Form;
        next[key] ??= issue.message;
      }
      setErrors(next);
      const first = FIELD_ORDER.find((key) => next[key]);
      document.getElementById(`field-${first}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSaving(true);
    try {
      const { photo, ...details } = result.data;
      const photoId = photo ? await uploadedPhotoId(photo) : "";
      const response = await submitRegistration({ data: { ...details, photoId } });
      setStory(undefined);
      setSaved(response);
      // Draw the finished card and TV slide and store them in Drive, in the background.
      setCardJob({ form: { ...form }, phone: details.phone, reference: response.reference, hasPhoto: response.hasPhoto });
      setNudge((n) => n + 1);
    } catch (error) {
      const closed = error instanceof Error && error.message.includes(REGISTRATION_CLOSED);
      setFailure(closed
        ? "Registration has closed. Please contact Team Athletiq."
        : "We couldn't save your card, so nothing was submitted. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  const factLeft = FUN_FACT_MAX - form.funFact.length;
  const missing = REQUIRED.filter((key) => !isDone(form, key));
  const answered = REQUIRED.length - missing.length;

  const saver = cardJob && (
    <CardSaver key={cardJob.reference} job={cardJob} onStory={(image) => setStory(image ? storyFile(image, cardJob.form.fullName) : null)} />
  );

  async function shareStory() {
    if (!story) return;
    try {
      await navigator.share({ files: [story] });
    } catch (error) {
      // Closing the share menu is not an error; anything else falls back to a download.
      if (!(error instanceof DOMException && error.name === "AbortError")) downloadFile(story);
    }
  }

  if (saved) {
    return (
      <>
      <div className="donepage">
        <header className="donepage-bar">
          <button type="button" className="back" onClick={() => setSaved(undefined)}><ArrowLeft aria-hidden="true" /> Back to registration</button>
        </header>
        <main className="donepage-main">
          <div className="donepage-card"><AuctionCard form={form} final photoOnFile={saved.hasPhoto} /></div>
          <section className="donebox" role="status">
            <h1><span className="done-mark"><Check aria-hidden="true" /></span>{saved.action === "new" ? "Registration complete" : "Your card is updated"}</h1>
            <p>You're in the auction. See you on Tuesday, 8 December at the Sense HQ office. This is the card the room will see when your name is called.</p>
            <dl>
              <dt>Reference</dt><dd>{saved.reference}</dd>
              <dt>Saved at</dt><dd>{saved.savedAt} IST</dd>
            </dl>
            {!form.photo && (
              <p className="donebox-small">{saved.hasPhoto
                ? "We've kept the photo you sent earlier. To change it, go back, add a new one and submit again with the same phone number."
                : "No photo yet. When you have one, go back, add it and submit again with the same phone number."}</p>
            )}
            {story !== null && (
              <div className="share">
                <p className="share-label">Share your card on your Instagram story, WhatsApp or anywhere else.</p>
                {story === undefined ? (
                  <p className="share-wait"><LoaderCircle className="spin" aria-hidden="true" /> Preparing your card…</p>
                ) : (
                  <div className="share-buttons">
                    {canShareFile(story) && (
                      <button type="button" className="share-btn share-btn-main" onClick={shareStory}><Share2 aria-hidden="true" /> Share</button>
                    )}
                    <button type="button" className="share-btn" onClick={() => downloadFile(story)}><Download aria-hidden="true" /> Download card</button>
                  </div>
                )}
              </div>
            )}
            <p className="donebox-small">Made a mistake? Go back, fix it and submit again with the same phone number. It replaces this card.</p>
          </section>
        </main>
      </div>
      {saver}
      </>
    );
  }

  return (
    <>
    <div className="page">
      <section className="intro">
        <img className="intro-logo" src={senseLogo} alt="Sense" />
        <h1>Hello, <span>Sense HQ!</span></h1>
        <p className="intro-lede">We're super excited to be hosting and organising the sports carnival for the 18th of December!</p>

        <ul className="dates" aria-label="Key dates">
          <li className="date date-auction">
            <span className="date-day">08</span>
            <span className="date-month">December 2026</span>
            <span className="date-weekday">Tuesday</span>
            <b>The Auction</b>
            <span className="date-where">At the Sense HQ office</span>
          </li>
          <li className="date date-carnival">
            <span className="date-day">18</span>
            <span className="date-month">December 2026</span>
            <span className="date-weekday">Friday</span>
            <b>The Carnival</b>
            <span className="date-where">Badminton · Table tennis · Pickleball · Cricket</span>
          </li>
        </ul>

        <div className="notice" role="note">
          <div className="notice-head">
            <span className="notice-icon"><ClipboardCheck aria-hidden="true" /></span>
            <div>
              <p className="notice-tag">Compulsory</p>
              <p className="notice-title">This form is compulsory to fill for everyone, players and captains.</p>
              <p className="notice-sub">Please fill it in before Monday, 7 December.</p>
            </div>
          </div>
          <div className="notice-msg">
            <p>Requesting everyone taking part in the carnival to fill up the form to be fully up and geared for the auction.</p>
            <p className="notice-sign">Thank you and Best Regards,<img src={athletiqLogo} alt="Team Athletiq" width={96} height={16} /></p>
          </div>
        </div>
      </section>

      <aside className="stage" aria-live="polite">
        <div className="swing">
          <AuctionCard form={form} />
        </div>
        <p className="stage-hint">Your card builds as you fill the form. These are the details the room will see when your name is called.</p>
      </aside>

      <div className="formwrap">
        <form className="regcard" onSubmit={submit} noValidate aria-labelledby="form-title">
          <div className="regcard-head">
            <div>
              <h2 id="form-title">Registration form</h2>
              <p>Five short sections. Every field marked <span className="req" aria-hidden="true">*</span> is required.</p>
            </div>
          </div>

          <div className={answered === REQUIRED.length ? "progress is-complete" : "progress"} aria-live="polite">
            <div className="progress-text">
              <b>{answered === REQUIRED.length ? "All required fields done" : `${answered} of ${REQUIRED.length} required fields done`}</b>
              <span>{answered === REQUIRED.length ? "Submit at the bottom" : `${REQUIRED.length - answered} to go`}</span>
            </div>
            <div className="progress-bar"><i style={{ width: `${(answered / REQUIRED.length) * 100}%` }} /></div>
          </div>

          <Section n={1} title="Your details" note="How the organisers reach you.">
            <Field id="fullName" label="Full name" error={errors.fullName}>
              <input id="fullName" autoComplete="name" value={form.fullName} maxLength={80} placeholder="e.g. Priya Raman" onChange={(e) => update("fullName", e.target.value)} />
            </Field>
            <div className="pair">
              <Field id="phone" label="Phone number" error={errors.phone}>
                <input id="phone" type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} maxLength={14} placeholder="10-digit mobile" onChange={(e) => update("phone", e.target.value)} />
              </Field>
              <Field id="email" label="Email ID" hint={`your @${EMAIL_DOMAIN} email`} error={errors.email}>
                <input id="email" type="email" autoComplete="email" value={form.email} placeholder={`you@${EMAIL_DOMAIN}`} onChange={(e) => update("email", e.target.value)} />
              </Field>
            </div>
          </Section>

          <Section n={2} title="Category and kit" note="For the draws and your team jersey.">
            <Choices name="gender" label="Gender" options={GENDERS} value={form.gender} error={errors.gender} onPick={(v) => update("gender", v)} />
            <Choices name="jerseySize" label="Jersey size" options={JERSEY_SIZES} value={form.jerseySize} error={errors.jerseySize} onPick={(v) => update("jerseySize", v)} />
            <p className="help">Phone, email, gender and jersey size stay with the organisers. They never go on your card.</p>
          </Section>

          <Section n={3} title="Your photo" note="Optional, but cards with a photo stand out.">
            <Field id="photo" label="A presentable photograph" hint="shown on your auction card" optional error={errors.photo}>
              <label className={form.photo ? "upload has-photo" : "upload"} htmlFor="photo">
                <input id="photo" type="file" accept="image/*" onChange={pickPhoto} />
                <span className="upload-thumb" style={form.photo ? { backgroundImage: `url(${form.photo})` } : undefined}>
                  {photoBusy ? <LoaderCircle className="spin" aria-hidden="true" /> : !form.photo && <Camera aria-hidden="true" />}
                </span>
                <span className="upload-text">
                  <b>{form.photo ? "Change photo" : "Upload a photo"}</b>
                  Face clearly visible, good light
                </span>
              </label>
            </Field>
            <p className="help">No photo handy? Submit without one. Add it later by submitting again with the same phone number.</p>
          </Section>

          <Section n={4} title="Rate yourself" note="1 = beginner, 5 = pro. Pick NA for any sport you don't play.">
            {SPORTS.map((sport) => (
              <Rating key={sport.key} name={sport.key} label={sport.label} value={form[sport.key]} error={errors[sport.key]} onPick={(v) => update(sport.key, v)} />
            ))}
            <Choices name="cricketRole" label="Your role in cricket" options={CRICKET_ROLES} value={form.cricketRole} error={errors.cricketRole} onPick={(v) => update("cricketRole", v)} display={(o) => (o === "NA" ? "NA · don't play" : o)} />
          </Section>

          <Section n={5} title="Fun fact" note="One line the room will remember when your name is called.">
            <Field id="funFact" label="A fun fact about yourself" hint="shown on your auction card" error={errors.funFact}>
              <textarea id="funFact" rows={3} value={form.funFact} maxLength={FUN_FACT_MAX} placeholder="Something the room will remember" onChange={(e) => update("funFact", e.target.value)} />
              <span className={factLeft < 20 ? "count is-low" : "count"}>{factLeft} left</span>
            </Field>
          </Section>

          <div className="regcard-foot">
            {missing.length > 0 && Object.values(errors).some(Boolean) && (
              <p className="failure" role="alert">Still to fill: {missing.map((key) => LABELS[key]).join(", ")}.</p>
            )}
            {failure && <p className="failure" role="alert">{failure}</p>}
            <button className="submit" type="submit" disabled={saving || photoBusy}>
              {saving ? <><LoaderCircle className="spin" aria-hidden="true" /> Saving your card…</> : "Submit registration"}
            </button>
            <p className="submit-note">Takes a couple of seconds. Don't close the page. Need to change something later? Submit again with the same phone number and your card is replaced.</p>
          </div>
        </form>
        <p className="powered">Organised by <img src={athletiqLogo} alt="Team Athletiq" width={96} height={16} /></p>
      </div>
    </div>
    {saver}
    </>
  );
}
