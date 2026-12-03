import type React from "react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Camera, Check, LoaderCircle } from "lucide-react";
import { CRICKET_ROLES, FUN_FACT_MAX, SPORTS, registrationSchema, type RegistrationInput, type SportKey } from "@/lib/registration";
import { REGISTRATION_CLOSED, submitRegistration, uploadRegistrationPhoto } from "@/lib/submit-registration";
import senseLogo from "@/assets/sense-logo.jpg";

type Form = Omit<RegistrationInput, SportKey | "cricketRole"> & Record<SportKey, string> & { cricketRole: string };
type Errors = Partial<Record<keyof Form, string>>;
type Saved = { lot: string; action: "new" | "updated"; reference: string; savedAt: string };

const EMPTY: Form = { fullName: "", phone: "", email: "", badminton: "", tableTennis: "", pickleball: "", cricket: "", cricketRole: "", funFact: "", photo: "" };
const FIELD_ORDER: (keyof Form)[] = ["fullName", "phone", "email", "photo", "badminton", "tableTennis", "pickleball", "cricket", "cricketRole", "funFact"];

/** Longest side 1080px, JPEG: a phone photo of 4–8 MB becomes ~150–300 KB, so the upload is quick on mobile data. */
async function resizePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1080 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

function roleLine(role: string) {
  if (!role) return "";
  return role === "NA" ? "Doesn't play cricket" : `Cricket · ${role}`;
}

/** The four Sense dots, drawn as the card's crest. */
function SenseCrest() {
  return (
    <svg viewBox="0 0 40 40" className="pcard-crest" aria-hidden="true">
      <circle cx="20" cy="20" r="20" fill="#fff" />
      <circle cx="25" cy="12.5" r="4.2" fill="#f05a28" />
      <circle cx="14" cy="18" r="4.2" fill="#ffd350" />
      <circle cx="25.5" cy="23" r="4.2" fill="#2fa510" />
      <circle cx="14.5" cy="28.5" r="4.2" fill="#755ff0" />
    </svg>
  );
}

/** The auction card itself: a collectible player card that fills in as the form is typed. */
function AuctionCard({ form }: { form: Form }) {
  const name = form.fullName.trim();
  return (
    <article className="pcard" aria-label="Your auction card preview">
      <header className="pcard-plate">
        <p>Sense Carnival ’26</p>
        <SenseCrest />
      </header>
      <div className={form.photo ? "pcard-body has-photo" : "pcard-body"} style={form.photo ? { backgroundImage: `url(${form.photo})` } : undefined}>
        {!form.photo && <span className="pcard-nophoto"><Camera aria-hidden="true" />Your photo</span>}
        <div className="pcard-left">
          <p className={name ? "pcard-name" : "pcard-name is-empty"} style={{ "--len": Math.max((name || "Your name").length, 9) } as React.CSSProperties}>
            {name || "Your name"}
          </p>
          <p className={form.cricketRole ? "pcard-role" : "pcard-role is-empty"}><i />{roleLine(form.cricketRole) || "Cricket role"}</p>
          <dl className="pcard-stats">
            {SPORTS.map((sport) => (
              <div key={sport.key} className={`tone-${sport.tone}`}>
                <dt><i />{sport.label}</dt>
                <dd className={form[sport.key] ? (form[sport.key] === "NA" ? "is-na" : undefined) : "is-empty"}>{form[sport.key] ? (form[sport.key] === "NA" ? "NA" : `${form[sport.key]}/5`) : "–"}</dd>
              </div>
            ))}
          </dl>
          <div className="pcard-fact">
            <span>Fun fact</span>
            <p className={form.funFact.trim() ? undefined : "is-empty"}>{form.funFact.trim() || "Your fun fact goes here."}</p>
          </div>
        </div>
        <aside className="pcard-strip" aria-hidden="true">
          <span className="pcard-vert">Auction card · 8 Dec</span>
          <span className="pcard-vert pcard-by">Team Athletiq</span>
        </aside>
      </div>
    </article>
  );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error: string | undefined; children: ReactNode }) {
  return (
    <div className={error ? "field has-error" : "field"} id={`field-${id}`}>
      <label htmlFor={id}>
        {label}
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
      <legend>{label}</legend>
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

/** One sport: five level tiles (with signal bars) plus an "I don't play" switch that records NA. */
function Rating({ name, label, tone, value, error, onPick }: {
  name: string; label: string; tone: string; value: string; error: string | undefined; onPick: (value: string) => void;
}) {
  const na = value === "NA";
  return (
    <fieldset className={`rating tone-${tone}${na ? " is-na" : ""}${error ? " has-error" : ""}`} id={`field-${name}`} aria-label={`${label}, out of 5`}>
      <div className="rating-head">
        <p className="rating-name">{label}</p>
        <label className="noplay">
          <input type="checkbox" role="switch" checked={na} onChange={(e) => onPick(e.target.checked ? "NA" : "")} />
          <b aria-hidden="true" />I don't play
        </label>
      </div>
      <div className="levels">
        {[1, 2, 3, 4, 5].map((level) => (
          <label key={level} className="level">
            <input type="radio" name={name} value={level} checked={value === String(level)} disabled={na} onChange={() => onPick(String(level))} />
            <span>
              {level}
              <i aria-hidden="true">{[1, 2, 3, 4, 5].map((bar) => <u key={bar} className={bar <= level ? "f" : undefined} />)}</i>
            </span>
          </label>
        ))}
      </div>
      {!na && <div className="scale-ends" aria-hidden="true"><span>Beginner</span><span>Pro</span></div>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
  );
}

export function AuctionCardForm() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved>();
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
      const photoId = await uploadedPhotoId(photo);
      const response = await submitRegistration({ data: { ...details, photoId } });
      setSaved(response);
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
  const done = {
    about: form.fullName.trim().length > 1 && /\d{10}/.test(form.phone.replace(/\D/g, "")) && /.+@.+\..+/.test(form.email),
    photo: Boolean(form.photo),
    rate: SPORTS.every((sport) => form[sport.key]) && Boolean(form.cricketRole),
    fact: form.funFact.trim().length >= 3,
  };

  if (saved) {
    return (
      <div className="donepage">
        <header className="donepage-bar">
          <button type="button" className="back" onClick={() => setSaved(undefined)}><ArrowLeft aria-hidden="true" /> Back to registration</button>
        </header>
        <main className="donepage-main">
          <div className="donepage-card"><AuctionCard form={form} /></div>
          <section className="donebox" role="status">
            <h1><span className="done-mark"><Check aria-hidden="true" /></span>{saved.action === "new" ? "Registration complete" : "Your card is updated"}</h1>
            <p>You're in the auction. See you on Tuesday, 8 December at the Sense HQ office. This is the card the room will see when your name is called.</p>
            <dl>
              <dt>Reference</dt><dd>{saved.reference}</dd>
              <dt>Saved at</dt><dd>{saved.savedAt} IST</dd>
            </dl>
            <p className="donebox-small">Made a mistake? Go back, fix it and submit again with the same phone number. It replaces this card.</p>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="page">
      <section className="intro">
        <img className="intro-logo" src={senseLogo} alt="Sense" />
        <h1>Hello, <span>Sense HQ!</span></h1>
        <p className="intro-lede">We're super excited to be hosting and organising the sports carnival for the 18th of December!</p>

        <ul className="dates" aria-label="Key dates">
          <li className="date date-auction">
            <span className="date-day">08</span>
            <span className="date-month">Dec · Tue</span>
            <b>The auction</b>
            <span className="date-where">At the Sense HQ office</span>
          </li>
          <li className="date date-carnival">
            <span className="date-day">18</span>
            <span className="date-month">Dec · Fri</span>
            <b>The carnival</b>
            <span className="date-where">Badminton · Table tennis · Pickleball · Cricket</span>
          </li>
        </ul>

        <div className="who" role="note">
          <Check aria-hidden="true" />
          <p><b>This form is compulsory for everyone taking part, players and captains.</b>Please fill it in before the auction on 8 December.</p>
        </div>

        <figure className="note">
          <blockquote>Requesting everyone taking part in the carnival to fill up the form to be fully up and geared for the auction.</blockquote>
          <figcaption>Thank you and Best Regards, <b>Team Athletiq</b> 😊</figcaption>
        </figure>
      </section>

      <aside className="stage" aria-live="polite">
        <div className="swing">
          <AuctionCard form={form} />
        </div>
        <p className="stage-hint">Your card builds as you fill the form. These are the details the room will see when your name is called.</p>
      </aside>

        <form className="form" onSubmit={submit} noValidate>
          <div className={done.about ? "group is-done" : "group"}>
            <h2><span className="step" aria-hidden="true">1</span>About you</h2>
            <Field id="fullName" label="Full name" error={errors.fullName}>
              <input id="fullName" autoComplete="name" value={form.fullName} maxLength={80} placeholder="e.g. Priya Raman" onChange={(e) => update("fullName", e.target.value)} />
            </Field>
            <div className="pair">
              <Field id="phone" label="Phone number" error={errors.phone}>
                <input id="phone" type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} maxLength={14} placeholder="10-digit mobile" onChange={(e) => update("phone", e.target.value)} />
              </Field>
              <Field id="email" label="Email ID" error={errors.email}>
                <input id="email" type="email" autoComplete="email" value={form.email} placeholder="you@sensehq.com" onChange={(e) => update("email", e.target.value)} />
              </Field>
            </div>
            <p className="private">Phone and email stay with the organisers. They never go on your card.</p>
          </div>

          <div className={done.photo ? "group is-done" : "group"}>
            <h2><span className="step" aria-hidden="true">2</span>Your photo</h2>
            <Field id="photo" label="A presentable photograph" hint="shown on your auction card" error={errors.photo}>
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
          </div>

          <div className={done.rate ? "group is-done" : "group"}>
            <h2><span className="step" aria-hidden="true">3</span>Rate yourself</h2>
            <p className="group-note">Out of 5. Switch on “I don't play” for any sport you skip.</p>
            {SPORTS.map((sport) => (
              <Rating key={sport.key} name={sport.key} label={sport.label} tone={sport.tone} value={form[sport.key]} error={errors[sport.key]} onPick={(v) => update(sport.key, v)} />
            ))}
            <Choices name="cricketRole" label="Your role in cricket" options={CRICKET_ROLES} value={form.cricketRole} error={errors.cricketRole} onPick={(v) => update("cricketRole", v)} display={(o) => (o === "NA" ? "NA · don't play" : o)} />
          </div>

          <div className={done.fact ? "group is-done" : "group"}>
            <h2><span className="step" aria-hidden="true">4</span>The fun bit</h2>
            <Field id="funFact" label="A fun fact about yourself" hint="shown on your auction card" error={errors.funFact}>
              <textarea id="funFact" rows={3} value={form.funFact} maxLength={FUN_FACT_MAX} placeholder="Something the room will remember" onChange={(e) => update("funFact", e.target.value)} />
              <span className={factLeft < 20 ? "count is-low" : "count"}>{factLeft} left</span>
            </Field>
          </div>

          {failure && <p className="failure" role="alert">{failure}</p>}
          <button className="submit" type="submit" disabled={saving || photoBusy}>
            {saving ? <><LoaderCircle className="spin" aria-hidden="true" /> Saving your card…</> : <>Submit my registration <ArrowRight aria-hidden="true" /></>}
          </button>
          <p className="submit-note">Takes a couple of seconds. Don't close the page.</p>
        </form>
    </div>
  );
}
