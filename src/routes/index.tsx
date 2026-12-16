import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { GitFork, House, Medal, Table2 } from "lucide-react";
import senseLogo from "@/assets/sense-logo.jpg";
import athletiqLogo from "@/assets/athletiq-logo.png";
import { FixturesView, HomeView, PointsView } from "@/components/carnival/Views";
import { WinnersView } from "@/components/carnival/Winners";
import { MatchSheet } from "@/components/carnival/MatchSheet";
import { EVENTS } from "@/lib/carnival/model";
import { getCarnival } from "@/lib/carnival/server";
import carnivalCss from "../carnival.css?url";

const TABS = [
  { id: "home", label: "Home", icon: House },
  { id: "fixtures", label: "Fixtures", icon: GitFork },
  { id: "winners", label: "Winners", icon: Medal },
  { id: "points", label: "Points", icon: Table2 },
] as const;
type Tab = (typeof TABS)[number]["id"];
type Search = { tab?: Tab; event?: string; demo?: 1 };

const carnivalQuery = (demo: boolean) =>
  queryOptions({ queryKey: ["carnival", demo], queryFn: () => getCarnival({ data: { demo } }), refetchInterval: 20_000, staleTime: 10_000 });

const TITLE = "Sense Sports Carnival 2026";
const ABOUT = "Fixtures, winners and the house points table. Friday, 18 December at The Majestine Sports.";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const tab = TABS.find((t) => t.id === s["tab"])?.id;
    const event = EVENTS.find((e) => e.id === s["event"])?.id;
    return { ...(tab && { tab }), ...(event && { event }), ...(String(s["demo"]) === "1" && { demo: 1 as const }) };
  },
  loaderDeps: ({ search }) => ({ demo: Boolean(search.demo) }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(carnivalQuery(deps.demo)),
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: ABOUT },
      { name: "theme-color", content: "#fbfaf6" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: ABOUT },
    ],
    links: [
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Anton&family=Outfit:wght@400..800&display=swap" },
      { rel: "stylesheet", href: carnivalCss },
    ],
  }),
  component: CarnivalSite,
});

function CarnivalSite() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const initial = Route.useLoaderData();
  const { data } = useQuery({ ...carnivalQuery(Boolean(search.demo)), initialData: initial, initialDataUpdatedAt: initial.updatedAt });
  const [openId, setOpenId] = useState<string | null>(null);
  const tab = search.tab ?? "home";

  const go = (next: Search) => {
    void navigate({ search: (s) => ({ ...(s.demo && { demo: s.demo }), ...(s.event && { event: s.event }), ...next }), resetScroll: next.tab !== tab });
  };
  const views = {
    data,
    openEvent: (event: string) => go({ tab: "fixtures", event }),
    openMatch: (m: { id: string }) => setOpenId(m.id),
  };
  const tabs = (icons: boolean) =>
    TABS.map(({ id, label, icon: Icon }) => (
      <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => go({ tab: id })}>
        {icons && <Icon aria-hidden="true" />}
        {label}
      </button>
    ));

  return (
    <div className="sc sc-site">
      <header className="sc-top">
        <div>
          <button type="button" className="sc-brand" onClick={() => go({ tab: "home" })} aria-label="Sense Sports Carnival, home"><img src={senseLogo} alt="Sense" width={360} height={110} /><span><span>Sports</span> <span>Carnival 2026</span></span></button>
          <nav aria-label="Sections">{tabs(false)}</nav>
          <span className="sc-by">Powered by <img src={athletiqLogo} alt="Athletiq" width={480} height={80} /></span>
        </div>
      </header>
      {data.demo && <p className="sc-banner">Sample players and scores, for preview only.</p>}
      {data.error && <p className="sc-banner" role="status">{data.error} Trying again every few seconds.</p>}

      <main>
        {tab === "home" && <HomeView {...views} openPoints={() => go({ tab: "points" })} />}
        {tab === "fixtures" && <FixturesView {...views} event={search.event ?? "cricket"} />}
        {tab === "winners" && <WinnersView data={data} openEvent={views.openEvent} />}
        {tab === "points" && <PointsView {...views} />}
      </main>

      <footer className="sc-foot">
        <p>Play fair, back your house, and see you on the court.</p>
        <a href="/auction/index.html">House squads from the auction</a>
      </footer>
      <nav className="sc-bottom" aria-label="Sections">{tabs(true)}</nav>
      <MatchSheet match={data.matches.find((m) => m.id === openId)} all={data.matches} onClose={() => setOpenId(null)} />
    </div>
  );
}
