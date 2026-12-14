import type React from "react";
import { Camera, UserRound } from "lucide-react";
import { SPORTS, type RegistrationInput, type SportKey } from "@/lib/registration";
import athletiqLogo from "@/assets/athletiq-logo.png";

export type Form = Omit<RegistrationInput, SportKey | "cricketRole" | "gender" | "jerseySize"> & Record<SportKey, string> & { cricketRole: string; gender: string; jerseySize: string };

function roleLine(role: string) {
  if (!role) return "";
  return role === "NA" ? "No cricket" : role;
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
/** The player's highest-rated sport(s), shown as a badge. None below 3/5 or when every sport is NA. */
function bestSport(form: Form) {
  const rated = SPORTS.map((sport) => ({ label: sport.label, value: Number(form[sport.key]) })).filter((r) => r.value > 0);
  const top = Math.max(0, ...rated.map((r) => r.value));
  if (top < 3) return "";
  const best = rated.filter((r) => r.value === top).map((r) => r.label);
  return best.length > 2 ? "Multi-sport" : `Best · ${best.join(" & ")}`;
}

function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1]![0] : "")).toUpperCase();
}

/**
 * While filling in, an empty photo slot says the photo goes there.
 * Once saved without a photo (it's optional), the slot shows the player's initials instead,
 * or the photo already on file if they registered with one before.
 */
export function AuctionCard({ form, final = false, photoOnFile = false }: { form: Form; final?: boolean; photoOnFile?: boolean }) {
  const name = form.fullName.trim();
  const best = bestSport(form);
  const slot = form.photo
    ? <span className="pcard-photo" style={{ backgroundImage: `url(${form.photo})` }} aria-hidden="true" />
    : final
      ? <span className="pcard-monogram" aria-hidden="true"><b>{initials(name) || <UserRound />}</b>{photoOnFile && <small>Photo on file</small>}</span>
      : <span className="pcard-nophoto"><Camera aria-hidden="true" /><b>Your photo goes here</b><small>Optional · add it in the form</small></span>;
  return (
    <article className="pcard" aria-label="Your auction card preview">
      <div className="pcard-inner">
        <header className="pcard-head">
          <SenseCrest />
          <p className="pcard-title">Sense Sports Carnival 2026</p>
        </header>
        <div className="pcard-top">
          {slot}
          {best && <span className="pcard-best">{best}</span>}
          <svg className="pcard-swoosh" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="pcard-gold" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#b8862f" />
                <stop offset="0.35" stopColor="#f7e4a1" />
                <stop offset="0.55" stopColor="#d6a94c" />
                <stop offset="0.8" stopColor="#fff3cf" />
                <stop offset="1" stopColor="#c99a3e" />
              </linearGradient>
            </defs>
            <path d="M0 22 C120 6 260 2 400 10 L400 40 L0 40 Z" fill="url(#pcard-gold)" />
            <path d="M0 18 C120 2 260 -2 400 6 L400 12 C260 4 120 8 0 26 Z" fill="#fff" />
          </svg>
        </div>
        <div className="pcard-band">
          <div className="pcard-id">
            <p className={name ? "pcard-name" : "pcard-name is-empty"} style={{ "--len": Math.max((name || "Your name").length, 10) } as React.CSSProperties}>
              {name || "Your name"}
            </p>
            <p className={form.cricketRole ? "pcard-role" : "pcard-role is-empty"}>{roleLine(form.cricketRole) || "Cricket role"} <span>|</span> Auction · 15 Dec</p>
          </div>
        </div>
        <div className="pcard-panel">
          <dl className="pcard-stats">
            {SPORTS.map((sport) => (
              <div key={sport.key}>
                <dd className={form[sport.key] ? (form[sport.key] === "NA" ? "is-na" : undefined) : "is-empty"}>{form[sport.key] ? (form[sport.key] === "NA" ? "NA" : `${form[sport.key]}/5`) : "–"}</dd>
                <dt>{sport.label}</dt>
              </div>
            ))}
          </dl>
          <div className="pcard-fact">
            <span>Fun fact</span>
            <p className={form.funFact.trim() ? undefined : "is-empty"}>{form.funFact.trim() || "Your fun fact goes here."}</p>
          </div>
          <p className="pcard-powered">Powered by<img src={athletiqLogo} alt="Athletiq" /></p>
        </div>
      </div>
    </article>
  );
}
