import { ArrowRight } from "lucide-react";
import senseLogo from "@/assets/sense-logo.jpg";
import athletiqLogo from "@/assets/athletiq-logo.png";
import wolves from "@/assets/houses/wolves.jpg";
import goalDiggers from "@/assets/houses/goaldiggers.jpg";
import strikers from "@/assets/houses/strikers.jpg";
import superKings from "@/assets/houses/superkings.jpg";

const HOUSES = [
  { name: "Wolves of Mars", logo: wolves },
  { name: "The Goal Diggers", logo: goalDiggers },
  { name: "Sense Savage Strikers", logo: strikers },
  { name: "Super Kings", logo: superKings },
];
/** Shown instead of the form once registration is over. The auction page is the way forward. */
export function RegistrationClosed() {
  return (
    <div className="cl">
      <main className="cl-main">
        <img className="cl-logo" src={senseLogo} alt="Sense" />
        <p className="cl-tag">Registration closed</p>
        <h1>
          Everyone is in.
          <span>Now the auction.</span>
        </h1>
        <p className="cl-lede">
          Thank you to every player and captain who filled in their card. The pots are drawn and the four houses are ready to bid.
        </p>

        <a className="cl-cta" href="/auction/index.html">
          <span className="cl-cta-label">Player auction</span>
          <span className="cl-cta-when">Tuesday, 15 December · 4:30&nbsp;PM</span>
          <span className="cl-cta-where">At the Sense HQ office</span>
          <span className="cl-cta-go">
            Open the auction page <ArrowRight aria-hidden="true" />
          </span>
        </a>

        <dl className="cl-nums" aria-label="Registrations">
          <div><dt>Players</dt><dd>52</dd></div>
          <div><dt>Captains</dt><dd>8</dd></div>
          <div><dt>Houses</dt><dd>4</dd></div>
        </dl>

        <p className="cl-sign">
          Organised by <img src={athletiqLogo} alt="Team Athletiq" width={96} height={16} />
        </p>
      </main>

      <aside className="cl-board" aria-label="The four houses">
        <p className="cl-board-tag">The four houses</p>
        <ul className="cl-houses">
          {HOUSES.map((house) => (
            <li key={house.name}>
              <span className="cl-crest"><img src={house.logo} alt="" /></span>
              <b>{house.name}</b>
            </li>
          ))}
        </ul>

      </aside>
    </div>
  );
}
