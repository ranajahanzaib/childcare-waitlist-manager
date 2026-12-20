"use client";
import { mutate } from "@/lib/actions";
import type { Workspace as Data } from "@/lib/data";
import { money } from "@/lib/format";
import { compare, compatibility, gaps, minutes, overlap } from "@/lib/planning";
import { tableFeatures, useTable } from "@tanstack/react-table";
import { createAuthClient } from "better-auth/react";
import { addDays, format, startOfWeek } from "date-fns";
import {
  ArrowRight,
  ArrowUpRight,
  Baby,
  Bell,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Clock,
  Coins,
  Handshake,
  LayoutDashboard,
  ListFilter,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelsTopLeft,
  Plus,
  Repeat2,
  Search,
  Settings,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CalendarPlanner } from "./calendar-planner";
import { DeleteAccount } from "./delete-account";
import { DisputeForm } from "./dispute-form";
import { Button } from "./ui/button";
const nav = [
  ["Overview", "dashboard", LayoutDashboard],
  ["Children", "children", Baby],
  ["Waitlists", "waitlists", ListFilter],
  ["Offers", "offers", Handshake],
  ["Coverage calendar", "calendar", CalendarDays],
  ["Care circles", "circles", PanelsTopLeft],
  ["Backup swaps", "swaps", Repeat2],
  ["Credit ledger", "credits", Coins],
  ["Messages", "messages", MessageSquare],
] as const;
const titles: Record<string, string> = {
  dashboard: "Overview",
  children: "Children",
  waitlists: "Waitlists",
  offers: "Offers",
  "offers/compare": "Compare offers",
  calendar: "Coverage calendar",
  circles: "Care circles",
  swaps: "Backup swaps",
  credits: "Credit ledger",
  messages: "Messages",
  notifications: "Notifications",
  settings: "Settings",
  onboarding: "Household setup",
};
const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const client = createAuthClient();
export function Workspace({ data, path }: { data: Data; path: string }) {
  const router = useRouter();
  const [adjustmentReference, setAdjustmentReference] = useState("");
  const [requestDay, setRequestDay] = useState("");
  const [registeredProvider, setRegisteredProvider] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [archived, setArchived] = useState(false);
  const [view, setView] = useState("Table");
  const [filter, setFilter] = useState("");
  const [modal, setModal] = useState("");
  const [error, setError] = useState("");
  const [pending, transition] = useTransition();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(false);
  const [light, setLight] = useState(false);
  const [childId, setChildId] = useState(data.children[0]?.id || "");
  const child = data.children.find((c) => c.id === childId) || data.children[0];
  const base = path.split("/")[0];
  const demo = data.ctx.user.email === "parent@waitlist.local";
  useEffect(() => {
    if (demo && process.env.NODE_ENV === "development")
      client
        .getSession()
        .then((r) => {
          if (!r.data)
            return client.signIn.email({
              email: "parent@waitlist.local",
              password: "Demo-Workspace-2026!",
            });
        })
        .catch(() => {});
  }, [demo]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearch(true);
      }
      if (e.key === "Escape") {
        setModal("");
        setSearch(false);
        setMobile(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function open(m: string) {
    if (m.startsWith("adjustCredit:"))
      setAdjustmentReference(crypto.randomUUID());
    if (m !== "swap") setRequestDay("");
    setError("");
    setModal(m);
  }
  function submit(f: FormData) {
    transition(async () => {
      const r = await mutate(f);
      if (r.error) setError(r.error);
      else if (r.token) {
        setError("Invitation token: " + r.token);
      } else {
        setModal("");
        setError("");
        setSelected([]);
      }
    });
  }
  const provider = (id: string) =>
    data.providers.find((p) => p.id === id)?.name || "Provider";
  const active = data.apps.filter(
    (a) =>
      !a.archived &&
      !["Accepted", "Declined", "Withdrawn", "Expired"].includes(a.status),
  );
  const offers = data.offers
    .filter((o) => o.status === "Pending" && +new Date(o.deadline) > data.now)
    .sort((a, b) => +new Date(a.deadline) - +new Date(b.deadline));
  const paid = data.apps
    .filter((a) => a.depositStatus === "Paid")
    .reduce((n, a) => n + a.deposit, 0);
  const balance = data.credits.reduce((n, l) => n + l.units, 0) / 4;
  const first = offers[0];
  const firstApp = data.apps.find((a) => a.id === first?.applicationId);
  const planningDate =
    child && child.startDate > format(new Date(data.now), "yyyy-MM-dd")
      ? new Date(child.startDate + "T12:00:00")
      : new Date(data.now);
  const week = startOfWeek(planningDate, { weekStartsOn: 1 });
  const weekKey = format(week, "yyyy-MM-dd");
  const weekOffers = offers.filter(
    (o) =>
      o.startDate <= format(addDays(week, 4), "yyyy-MM-dd") &&
      data.apps.some(
        (a) => a.id === o.applicationId && a.childId === child?.id,
      ),
  );
  const uncovered = child
    ? dayNames.reduce((total, d, i) => {
        if (!child.days.includes(d)) return total;
        const key = format(addDays(week, i), "yyyy-MM-dd");
        if (key < child.startDate) return total;
        const covered = data.arrangements
          .filter(
            (a) =>
              a.childId === child.id &&
              a.startDate <= key &&
              (!a.endDate || a.endDate >= key) &&
              a.days.includes(d) &&
              !data.closures.some(
                (c) => c.providerId === a.providerId && c.date === key,
              ),
          )
          .map((a) => ({ start: minutes(a.start), end: minutes(a.end) }));
        return (
          total +
          gaps(
            { start: minutes(child.start), end: minutes(child.end) },
            covered,
          ).reduce((n, g) => n + g.end - g.start, 0)
        );
      }, 0)
    : 0;
  const title = titles[path] || titles[base] || "Workspace";
  function remaining(d: Date) {
    const hours = Math.max(0, Math.ceil((+new Date(d) - data.now) / 3600000));
    return hours >= 24
      ? `${Math.floor(hours / 24)}d ${hours % 24}h`
      : `${hours}h`;
  }
  const navContent = (
    <>
      <div className="brand">
        <div className="brandmark">W</div>
        {!collapsed && (
          <div>
            <strong>Waitlist</strong>
            <span>MANAGED</span>
          </div>
        )}
        <button
          className="mobileclose icon"
          onClick={() => setMobile(false)}
          aria-label="Close navigation"
        >
          <X size={18} />
        </button>
      </div>
      <div className="navlabel">WORKSPACE</div>
      <nav>
        {nav.map(([label, url, Icon]) => (
          <Link
            key={url}
            href={"/" + url}
            className={base === url ? "selected" : ""}
            title={label}
            aria-label={collapsed ? label : undefined}
          >
            <Icon size={19} />
            {!collapsed && <span>{label}</span>}
            {url === "offers" && offers.length > 0 && !collapsed && (
              <b className="navcount">{offers.length}</b>
            )}
          </Link>
        ))}
      </nav>
      <div className="navbottom">
        <Link href="/settings">
          <Settings size={19} />
          {!collapsed && "Settings"}
        </Link>
        <button onClick={() => setCollapsed(!collapsed)}>
          <PanelLeftClose size={19} />
          {!collapsed && "Collapse sidebar"}
        </button>
      </div>
    </>
  );
  return (
    <div
      className={
        "shell " + (light ? "light " : "") + (collapsed ? "compact" : "")
      }
    >
      <aside className={"sidebar " + (mobile ? "show" : "")}>
        {navContent}
      </aside>
      <div className="main">
        <header className="topbar">
          <button
            className="icon mobilemenu"
            onClick={() => setMobile(true)}
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
          <div className="crumb">
            Workspace <span>/</span> <strong>{title}</strong>
          </div>
          <div className="topactions">
            <button className="searchbtn" onClick={() => setSearch(true)}>
              <Search size={17} />
              <span>Search workspace</span>
              <kbd>⌘ K</kbd>
            </button>
            <Link
              className="icon bell"
              href="/notifications"
              aria-label="Notifications"
            >
              <Bell size={19} />
              {offers.length > 0 && <i />}
            </Link>
            <button className="profile" onClick={() => open("profile")}>
              <span className="avatar">MB</span>
              <span>{data.ctx.user.name}</span>
              <ChevronDown size={15} />
            </button>
          </div>
        </header>
        <main className="content">
          <div className="pagehead">
            <div>
              <div className="eyebrow">
                <span className="eyedot" /> HOUSEHOLD WORKSPACE
              </div>
              <h1>{path === "dashboard" ? "Household overview" : title}</h1>
              <p>
                {path === "dashboard"
                  ? "Your childcare plans, decisions and coverage in one place."
                  : "Manage your household’s childcare coordination."}
              </p>
            </div>
            {["dashboard", "children", "waitlists"].includes(base) && (
              <Button
                onClick={() =>
                  open(base === "children" ? "child" : "application")
                }
              >
                <Plus size={18} />
                {base === "children" ? "Add child" : "Add application"}
              </Button>
            )}
          </div>
          {base === "dashboard" ? (
            <>
              {first && (
                <section className="attention">
                  <div className="attentionIcon">
                    <CalendarClock size={23} />
                  </div>
                  <div className="attentionText">
                    <div className="tag amber">ACTION REQUIRED</div>
                    <h2>Placement offer needs a decision</h2>
                    <p>
                      {firstApp && provider(firstApp.providerId)} ·{" "}
                      {
                        data.children.find((c) => c.id === firstApp?.childId)
                          ?.name
                      }{" "}
                      · Respond within {remaining(first.deadline)}
                    </p>
                  </div>
                  <Link className="outline" href={"/offers/" + first.id}>
                    Review offer <ArrowRight size={16} />
                  </Link>
                </section>
              )}
              <section className="stats" aria-label="Household summary">
                {[
                  [
                    ListFilter,
                    "Active waitlists",
                    active.filter((a) => a.status === "Waitlisted").length,
                    "Applications in progress",
                    "waitlists",
                  ],
                  [
                    Handshake,
                    "Pending offers",
                    offers.length,
                    first
                      ? "Next due in " + remaining(first.deadline)
                      : "No pending decisions",
                    "offers",
                  ],
                  [
                    Wallet,
                    "Deposits committed",
                    money(paid, data.ctx.house.currency),
                    "Paid deposits",
                    "waitlists",
                  ],
                  [
                    Coins,
                    "Care credits",
                    balance.toString(),
                    "Available credits",
                    "credits",
                  ],
                ].map(([Icon, label, value, sub, url]) => {
                  const I = Icon as typeof Coins;
                  return (
                    <Link
                      className="stat panel"
                      href={"/" + url}
                      key={String(label)}
                    >
                      <div className="statTop">
                        <span className="statIcon">
                          <I size={19} />
                        </span>
                        <ArrowUpRight size={16} />
                      </div>
                      <div className="statLabel">{String(label)}</div>
                      <strong>{String(value)}</strong>
                      <small>{String(sub)}</small>
                    </Link>
                  );
                })}
              </section>
              <div className="gridmain">
                <section className="panel coverage">
                  <div className="sectionhead">
                    <div>
                      <div className="eyebrow">SCHEDULE</div>
                      <h2>Weekly coverage</h2>
                    </div>
                    <Link className="textlink" href="/calendar">
                      Open calendar <ArrowRight size={15} />
                    </Link>
                  </div>
                  <div className="coveragebar">
                    <div className="childselect">
                      <Baby size={16} />
                      <select
                        aria-label="Select child"
                        value={childId}
                        onChange={(e) => setChildId(e.target.value)}
                      >
                        {data.children.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <span>
                      {format(week, "MMM d")} –{" "}
                      {format(addDays(week, 4), "MMM d")}
                    </span>
                  </div>
                  <Coverage
                    child={child}
                    arrangements={data.arrangements.filter(
                      (a) =>
                        a.startDate <= weekKey &&
                        (!a.endDate || a.endDate >= weekKey),
                    )}
                    offers={weekOffers}
                  />
                  <p className="coverage-summary">
                    {(uncovered / 60).toFixed(1)} hours without confirmed care
                    in this planning week
                  </p>
                </section>
                <section className="panel activity">
                  <div className="sectionhead">
                    <div>
                      <div className="eyebrow">HOUSEHOLD LOG</div>
                      <h2>Recent activity</h2>
                    </div>
                    <ClipboardList size={19} />
                  </div>
                  <div className="activitylist">
                    {data.events.slice(0, 5).map((e, i) => (
                      <div className="activityitem" key={e.id}>
                        <div className="activityIcon">
                          {i === 0 ? (
                            <Handshake size={16} />
                          ) : (
                            <Clock size={16} />
                          )}
                        </div>
                        <div>
                          <strong>{e.action}</strong>
                          <p>{e.entity}</p>
                          <small>
                            {format(new Date(e.createdAt), "MMM d, yyyy")}
                          </small>
                        </div>
                      </div>
                    ))}
                    {!data.events.length && <p>No activity yet.</p>}
                  </div>
                </section>
              </div>
              {data.swaps.some(
                (s) =>
                  [s.householdId, s.providerId].includes(data.ctx.house.id) &&
                  ["Confirmed", "In progress"].includes(s.status) &&
                  +new Date(s.end) > data.now,
              ) && (
                <section className="panel tablepanel upcoming">
                  <div className="sectionhead">
                    <h2>Upcoming backup care</h2>
                    <Link className="textlink" href="/swaps">
                      View requests <ArrowRight size={15} />
                    </Link>
                  </div>
                  {data.swaps
                    .filter(
                      (s) =>
                        [s.householdId, s.providerId].includes(
                          data.ctx.house.id,
                        ) &&
                        ["Confirmed", "In progress"].includes(s.status) &&
                        +new Date(s.end) > data.now,
                    )
                    .map((s) => (
                      <div className="record" key={s.id}>
                        {s.reason}
                        <span>{format(new Date(s.start), "PPp")}</span>
                      </div>
                    ))}
                </section>
              )}
              <section className="panel tablepanel">
                <div className="sectionhead">
                  <div>
                    <div className="eyebrow">APPLICATION TRACKER</div>
                    <h2>Active applications</h2>
                  </div>
                  <Link className="textlink" href="/waitlists">
                    View all <ArrowRight size={15} />
                  </Link>
                </div>
                <AppTable
                  apps={active.slice(0, 5)}
                  data={data}
                  provider={provider}
                />
              </section>
            </>
          ) : (
            <section className="panel tablepanel">
              {base === "waitlists" && (
                <>
                  <div className="sectionhead">
                    <h2>Applications</h2>
                    <div className="actions">
                      <input
                        aria-label="Search applications"
                        placeholder="Filter applications"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                      <select
                        aria-label="Filter status"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      >
                        <option value="">All statuses</option>
                        {[
                          "Researching",
                          "Applied",
                          "Waitlisted",
                          "Offer received",
                          "Accepted",
                          "Declined",
                          "Withdrawn",
                          "Expired",
                        ].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                      <label>
                        <input
                          type="checkbox"
                          checked={archived}
                          onChange={(e) => setArchived(e.target.checked)}
                        />{" "}
                        Show archived
                      </label>
                      {selected.length > 0 && (
                        <button
                          className="outline"
                          onClick={() => open("bulkArchive")}
                        >
                          Archive {selected.length} selected
                        </button>
                      )}
                      <select
                        aria-label="Application view"
                        value={view}
                        onChange={(e) => setView(e.target.value)}
                      >
                        {["Table", "Kanban", "Timeline"].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {view === "Table" ? (
                    <AppTable
                      apps={data.apps.filter(
                        (a) =>
                          a.archived === archived &&
                          (!filter || a.status === filter) &&
                          provider(a.providerId)
                            .toLowerCase()
                            .includes(query.toLowerCase()) &&
                          (path === base || a.id === path.split("/")[1]),
                      )}
                      data={data}
                      provider={provider}
                      selection={
                        path === base && !archived ? selected : undefined
                      }
                      onSelect={(id) =>
                        setSelected((v) =>
                          v.includes(id)
                            ? v.filter((x) => x !== id)
                            : [...v, id],
                        )
                      }
                    />
                  ) : (
                    <div className="board">
                      {[
                        ...new Set(
                          data.apps
                            .filter(
                              (a) =>
                                !a.archived &&
                                (!filter || a.status === filter) &&
                                provider(a.providerId)
                                  .toLowerCase()
                                  .includes(query.toLowerCase()),
                            )
                            .map((a) =>
                              view === "Kanban" ? a.status : a.applied,
                            ),
                        ),
                      ]
                        .sort()
                        .map((group) => (
                          <div className="boardcol" key={group}>
                            <strong>{group}</strong>
                            {data.apps
                              .filter(
                                (a) =>
                                  !a.archived &&
                                  (view === "Kanban" ? a.status : a.applied) ===
                                    group &&
                                  (!filter || a.status === filter) &&
                                  provider(a.providerId)
                                    .toLowerCase()
                                    .includes(query.toLowerCase()),
                              )
                              .map((a) => (
                                <Link
                                  className="result"
                                  key={a.id}
                                  href={"/waitlists/" + a.id}
                                >
                                  {provider(a.providerId)}
                                </Link>
                              ))}
                          </div>
                        ))}
                    </div>
                  )}
                  {path !== base && (
                    <div className="actions">
                      <button
                        className="outline"
                        onClick={() => open("editApplication")}
                      >
                        Edit details
                      </button>
                      <button
                        className="outline"
                        onClick={() => open("status")}
                      >
                        Update status
                      </button>
                      <button
                        className="outline"
                        onClick={() =>
                          open(
                            data.apps.find((a) => a.id === path.split("/")[1])
                              ?.archived
                              ? "restore"
                              : "archive",
                          )
                        }
                      >
                        {data.apps.find((a) => a.id === path.split("/")[1])
                          ?.archived
                          ? "Restore"
                          : "Archive"}
                      </button>
                      <button
                        className="outline"
                        onClick={() => open("external")}
                      >
                        Record offer
                      </button>
                      <button
                        className="outline"
                        onClick={() => open("document")}
                      >
                        Add document
                      </button>
                      <button
                        className="outline"
                        onClick={() => open("contact")}
                      >
                        Log contact
                      </button>
                    </div>
                  )}
                  {path !== base && (
                    <div>
                      <h2>Documents and contact history</h2>
                      {data.documents
                        .filter((d) => d.applicationId === path.split("/")[1])
                        .map((d) => (
                          <a
                            key={d.id}
                            className="result"
                            href={"/api/documents/" + d.id}
                            download
                          >
                            {d.name}
                          </a>
                        ))}
                      {data.contacts
                        .filter((c) => c.applicationId === path.split("/")[1])
                        .map((c) => (
                          <div className="record" key={c.id}>
                            {c.note}
                            <small>
                              {format(new Date(c.createdAt), "PPp")}
                            </small>
                          </div>
                        ))}
                    </div>
                  )}
                </>
              )}
              {path === "offers/compare" && (
                <Comparison data={data} provider={provider} />
              )}
              {base === "offers" && path !== "offers/compare" && (
                <>
                  <div className="sectionhead">
                    <h2>
                      {path === "offers/compare"
                        ? "Offer comparison"
                        : "Placement offers"}
                    </h2>
                    <Link className="textlink" href="/offers/compare">
                      Compare offers <ArrowRight size={15} />
                    </Link>
                  </div>
                  {data.offers
                    .filter(
                      (o) =>
                        path === "offers" ||
                        path === "offers/compare" ||
                        o.id === path.split("/")[1],
                    )
                    .map((o) => {
                      const a = data.apps.find((x) => x.id === o.applicationId);
                      return (
                        <div className="record" key={o.id}>
                          <div>
                            <strong>
                              {a ? provider(a.providerId) : "Offer"}
                            </strong>
                            <p>
                              {money(o.monthly, data.ctx.house.currency)} /
                              month · {o.days.join(", ")} · {o.start}–{o.end}
                            </p>
                            <small>
                              Deadline {format(new Date(o.deadline), "PPp")} ·{" "}
                              {o.status}
                            </small>
                          </div>
                          <div className="actions">
                            <Link className="outline" href={"/offers/" + o.id}>
                              Details
                            </Link>
                            {o.status === "Pending" &&
                              +new Date(o.deadline) > data.now && (
                                <button
                                  className="primary"
                                  onClick={() => open("decision:" + o.id)}
                                >
                                  Decide
                                </button>
                              )}
                          </div>
                        </div>
                      );
                    })}
                </>
              )}
              {base === "children" && (
                <>
                  <div className="sectionhead">
                    <h2>Child profiles</h2>
                  </div>
                  {data.children
                    .filter((c) => path === base || c.id === path.split("/")[1])
                    .map((c) => (
                      <div className="record" key={c.id}>
                        <div>
                          <strong>{c.name}</strong>
                          <p>
                            Age {c.age} · {c.careType} · {c.start}–{c.end}
                          </p>
                          <small>
                            Start {c.startDate} ·{" "}
                            {money(c.budget, data.ctx.house.currency)} budget
                          </small>
                        </div>
                        <div className="actions">
                          <Link href={"/children/" + c.id} className="outline">
                            View
                          </Link>
                          <button
                            className="outline"
                            onClick={() => open("editChild:" + c.id)}
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    ))}
                </>
              )}
              {base === "calendar" && (
                <>
                  <div className="sectionhead">
                    <h2>Coverage planner</h2>
                    <div className="actions">
                      <button
                        className="primary"
                        onClick={() => open("arrangement")}
                      >
                        Add arrangement
                      </button>
                      <a className="outline" href="/api/calendar" download>
                        Export ICS
                      </a>
                    </div>
                  </div>
                  <CalendarPlanner
                    data={data}
                    childId={childId}
                    setChildId={setChildId}
                    request={(day) => {
                      setRequestDay(day);
                      open("swap");
                    }}
                  />
                </>
              )}
              {base === "circles" && (
                <>
                  <div className="sectionhead">
                    <h2>Private circles</h2>
                    <div className="actions">
                      <button className="outline" onClick={() => open("join")}>
                        Join with token
                      </button>
                      <button
                        className="primary"
                        onClick={() => open("circle")}
                      >
                        Create circle
                      </button>
                    </div>
                  </div>
                  {data.circles
                    .filter(
                      (c) =>
                        !path.includes("/members") ||
                        c.id === path.split("/")[1],
                    )
                    .map((c) => (
                      <div className="record" key={c.id}>
                        <div>
                          <strong>{c.name}</strong>
                          <p>
                            {c.area} · {c.rules}
                          </p>
                        </div>
                        <div className="actions">
                          {path.endsWith("/members") ? (
                            <span>
                              {
                                data.circleMembers.filter(
                                  (m) => m.circleId === c.id,
                                ).length
                              }{" "}
                              member households
                            </span>
                          ) : (
                            <Link
                              className="outline"
                              href={"/circles/" + c.id + "/members"}
                            >
                              Members
                            </Link>
                          )}
                          {c.ownerId === data.ctx.house.id && (
                            <button
                              className="outline"
                              onClick={() => open("invite:" + c.id)}
                            >
                              Invite
                            </button>
                          )}
                        </div>
                        {path.endsWith("/members") && (
                          <div className="memberlist">
                            {data.circleMembers
                              .filter((m) => m.circleId === c.id)
                              .map((m) => (
                                <div className="record" key={m.householdId}>
                                  <span>
                                    {m.householdId === data.ctx.house.id
                                      ? "Your household"
                                      : "Member " + m.householdId.slice(0, 8)}
                                  </span>
                                  <div className="actions">
                                    {m.householdId === data.ctx.house.id &&
                                      c.ownerId !== m.householdId && (
                                        <button
                                          className="outline"
                                          onClick={() =>
                                            open(
                                              "membership:" +
                                                c.id +
                                                ":" +
                                                m.householdId +
                                                ":Leave",
                                            )
                                          }
                                        >
                                          Leave circle
                                        </button>
                                      )}
                                    {c.ownerId === data.ctx.house.id &&
                                      m.householdId !== c.ownerId &&
                                      (
                                        ["Remove", "Block", "Transfer"] as const
                                      ).map((op) => (
                                        <button
                                          key={op}
                                          className="outline"
                                          onClick={() =>
                                            open(
                                              "membership:" +
                                                c.id +
                                                ":" +
                                                m.householdId +
                                                ":" +
                                                op,
                                            )
                                          }
                                        >
                                          {op}
                                        </button>
                                      ))}
                                    {c.ownerId === data.ctx.house.id &&
                                      m.householdId !== c.ownerId && (
                                        <button
                                          className="outline"
                                          onClick={() =>
                                            open(
                                              "adjustCredit:" +
                                                c.id +
                                                ":" +
                                                m.householdId,
                                            )
                                          }
                                        >
                                          Adjust credits
                                        </button>
                                      )}
                                  </div>
                                </div>
                              ))}
                            {data.requests
                              .filter(
                                (r) =>
                                  r.circleId === c.id && r.status === "Pending",
                              )
                              .map((r) => (
                                <div className="record" key={r.id}>
                                  <span>Pending membership request</span>
                                  <div className="actions">
                                    {(["Approve", "Reject"] as const).map(
                                      (op) => (
                                        <button
                                          className="outline"
                                          key={op}
                                          onClick={() =>
                                            open(
                                              "membership:" +
                                                c.id +
                                                ":" +
                                                r.householdId +
                                                ":" +
                                                op,
                                            )
                                          }
                                        >
                                          {op}
                                        </button>
                                      ),
                                    )}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    ))}
                </>
              )}
              {base === "circles" &&
                path.endsWith("/members") &&
                data.disputes
                  .filter(
                    (d) =>
                      d.circleId === path.split("/")[1] && d.status === "Open",
                  )
                  .map((d) => (
                    <div className="record" key={d.id}>
                      <span>{d.reason}</span>
                      <DisputeForm id={d.id} />
                    </div>
                  ))}
              {base === "swaps" && (
                <>
                  <div className="sectionhead">
                    <h2>Backup requests</h2>
                    <button className="primary" onClick={() => open("swap")}>
                      <Plus size={16} />
                      New request
                    </button>
                  </div>
                  <p>
                    Demonstration requests · real arrangements are disabled
                    pending regional review.
                  </p>
                  {data.swaps
                    .filter((s) => path === base || s.id === path.split("/")[1])
                    .map((s) => (
                      <div className="record" key={s.id}>
                        <div>
                          <strong>{s.reason}</strong>
                          <p>
                            {format(new Date(s.start), "PPp")} –{" "}
                            {format(new Date(s.end), "p")}
                          </p>
                        </div>
                        <div className="actions">
                          <span className="tag">{s.status}</span>
                          {s.householdId === data.ctx.house.id &&
                            s.status === "Draft" && (
                              <button
                                className="outline"
                                onClick={() => open("publish:" + s.id)}
                              >
                                Publish
                              </button>
                            )}
                          {[s.householdId, s.providerId].includes(
                            data.ctx.house.id,
                          ) &&
                            [
                              "Confirmed",
                              "Completion requested",
                              "In progress",
                            ].includes(s.status) && (
                              <button
                                className="outline"
                                onClick={() => open("dispute:" + s.id)}
                              >
                                Dispute
                              </button>
                            )}
                          {((s.status === "Open" &&
                            s.householdId !== data.ctx.house.id) ||
                            (s.status === "Offer received" &&
                              s.householdId === data.ctx.house.id) ||
                            (["Confirmed", "Completion requested"].includes(
                              s.status,
                            ) &&
                              [s.householdId, s.providerId].includes(
                                data.ctx.house.id,
                              )) ||
                            (["Open", "Offer received", "Confirmed"].includes(
                              s.status,
                            ) &&
                              s.householdId === data.ctx.house.id)) && (
                            <button
                              className="outline"
                              onClick={() =>
                                open(
                                  (s.status === "Open" &&
                                  s.householdId !== data.ctx.house.id
                                    ? "propose"
                                    : s.status === "Offer received"
                                      ? "confirm"
                                      : s.status === "Confirmed" ||
                                          s.status === "Completion requested"
                                        ? "complete"
                                        : "cancel") +
                                    ":" +
                                    s.id,
                                )
                              }
                            >
                              {s.status === "Open" &&
                              s.householdId !== data.ctx.house.id
                                ? "Offer care"
                                : s.status === "Offer received"
                                  ? "Confirm care"
                                  : s.status === "Open"
                                    ? "Cancel"
                                    : "Confirm completion"}
                            </button>
                          )}
                          {s.householdId === data.ctx.house.id &&
                            ["Offer received", "Confirmed"].includes(
                              s.status,
                            ) && (
                              <button
                                className="outline"
                                onClick={() => open("cancel:" + s.id)}
                              >
                                Cancel
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                </>
              )}
              {base === "credits" && (
                <>
                  <h2>Credit transactions</h2>
                  <CreditChart credits={data.credits} />
                  {data.credits.map((l) => (
                    <div className="record" key={l.id}>
                      <strong>{l.reference}</strong>
                      <span>{l.units / 4} credits</span>
                    </div>
                  ))}
                </>
              )}
              {base === "settings" && (
                <>
                  <h2>Household settings</h2>
                  <button className="outline" onClick={() => open("settings")}>
                    Edit household
                  </button>
                  <button className="outline" onClick={() => setLight(!light)}>
                    Switch theme
                  </button>
                  <button className="outline" onClick={() => open("report")}>
                    Submit a report
                  </button>
                  <button
                    className="outline"
                    onClick={() => open("emailPreference")}
                  >
                    Email notifications
                  </button>
                  <a className="outline" href="/api/export" download>
                    Export household data
                  </a>
                  <button
                    className="outline"
                    onClick={() => open("deleteAccount")}
                  >
                    Delete account
                  </button>
                </>
              )}
              {base === "messages" && (
                <>
                  <h2>Private arrangement messages</h2>
                  {data.swaps
                    .filter(
                      (s) =>
                        [s.householdId, s.providerId].includes(
                          data.ctx.house.id,
                        ) && s.providerId,
                    )
                    .map((s) => (
                      <div className="record" key={s.id}>
                        <div>
                          <strong>{s.reason}</strong>
                          {data.messages
                            .filter((m) => m.swapId === s.id)
                            .map((m) => (
                              <p key={m.id}>
                                {m.householdId === data.ctx.house.id
                                  ? "You"
                                  : "Participant"}
                                : {m.body}
                              </p>
                            ))}
                        </div>
                        <button
                          className="outline"
                          onClick={() => open("message:" + s.id)}
                        >
                          Send message
                        </button>
                      </div>
                    ))}
                  {!data.messages.length && (
                    <p>
                      Messages are available to participants after a care
                      arrangement is confirmed.
                    </p>
                  )}
                </>
              )}
              {["notifications"].includes(base) && (
                <div className="empty">
                  <CircleHelp size={24} />
                  <h2>{title}</h2>
                  <p>
                    {base === "notifications"
                      ? "Recent household activity"
                      : base === "settings"
                        ? "Household: " + data.ctx.house.name
                        : "No records available in this workspace."}
                  </p>
                  {base === "notifications" &&
                    data.notifications.map((n) => <p key={n.id}>{n.body}</p>)}
                  {base === "notifications" &&
                    data.events.map((e) => (
                      <p key={e.id}>
                        {e.action} · {e.entity}
                      </p>
                    ))}
                </div>
              )}
            </section>
          )}
          <footer>
            Waitlist, Managed <span>·</span>{" "}
            {demo ? "Fictional demo workspace" : data.ctx.house.name}
          </footer>
        </main>
      </div>
      {(modal || search) && (
        <div
          className="overlay"
          onMouseDown={() => {
            setModal("");
            setSearch(false);
          }}
        >
          <div
            className="dialog panel"
            role="dialog"
            aria-modal="true"
            aria-label={search ? "Search workspace" : "Workspace action"}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              className="icon close"
              aria-label="Close dialog"
              onClick={() => {
                setModal("");
                setSearch(false);
              }}
            >
              <X size={19} />
            </button>
            {search ? (
              <>
                <h2>Search workspace</h2>
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a section"
                />
                {nav
                  .filter(([n]) =>
                    n.toLowerCase().includes(query.toLowerCase()),
                  )
                  .map(([n, u]) => (
                    <Link className="result" href={"/" + u} key={u}>
                      {n}
                      <ArrowRight size={15} />
                    </Link>
                  ))}
              </>
            ) : modal === "profile" ? (
              <>
                <h2>{data.ctx.user.name}</h2>
                <p>{data.ctx.house.name}</p>
                <button className="outline" onClick={() => setLight(!light)}>
                  {light ? <Moon size={16} /> : <Sun size={16} />} Switch theme
                </button>
                <button
                  className="outline"
                  onClick={async () => {
                    await client.signOut();
                    router.push("/login");
                    router.refresh();
                  }}
                >
                  Sign out
                </button>
              </>
            ) : modal === "deleteAccount" ? (
              <>
                <h2>Delete account</h2>
                <DeleteAccount />
              </>
            ) : (
              <form action={submit}>
                <h2>
                  {modal.startsWith("editChild:")
                    ? "Edit child"
                    : modal === "deleteAccount"
                      ? "Delete account"
                      : modal === "bulkArchive"
                        ? "Archive selected applications"
                        : modal === "restore"
                          ? "Restore application"
                          : modal === "editApplication"
                            ? "Edit application"
                            : modal === "arrangement"
                              ? "Add recurring arrangement"
                              : modal === "external"
                                ? "Record external offer"
                                : modal === "circle"
                                  ? "Create care circle"
                                  : modal === "join"
                                    ? "Join circle"
                                    : modal === "settings"
                                      ? "Household settings"
                                      : modal === "report"
                                        ? "Submit report"
                                        : modal.startsWith("invite:")
                                          ? "Invite a household"
                                          : modal.startsWith("message:")
                                            ? "Private message"
                                            : modal === "swap"
                                              ? "Request backup care"
                                              : modal.includes(":") &&
                                                  !modal.startsWith("decision:")
                                                ? "Confirm " +
                                                  modal.split(":")[0]
                                                : modal === "application"
                                                  ? "Add application"
                                                  : modal === "child"
                                                    ? "Add child"
                                                    : modal.startsWith(
                                                          "decision:",
                                                        )
                                                      ? "Respond to offer"
                                                      : modal === "status"
                                                        ? "Update application"
                                                        : "Archive application"}
                </h2>
                <input type="hidden" name="kind" value={modal.split(":")[0]} />
                {modal === "bulkArchive" && (
                  <>
                    {selected.map((id) => (
                      <input type="hidden" name="ids" value={id} key={id} />
                    ))}
                    <p>
                      Archive the selected applications? You can restore them
                      from the archived view.
                    </p>
                  </>
                )}
                {["document", "contact"].includes(modal) && (
                  <>
                    <input type="hidden" name="id" value={path.split("/")[1]} />
                    {modal === "document" ? (
                      <label>
                        PDF, PNG or JPEG up to 2 MB
                        <input
                          type="file"
                          name="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          required
                        />
                      </label>
                    ) : (
                      <label>
                        Contact notes
                        <textarea name="note" required minLength={3} />
                      </label>
                    )}
                  </>
                )}
                {modal === "restore" && (
                  <>
                    <input type="hidden" name="id" value={path.split("/")[1]} />
                    <p>Restore this application?</p>
                  </>
                )}
                {modal.startsWith("editChild:") && (
                  <ChildFields
                    child={data.children.find(
                      (c) => c.id === modal.split(":")[1],
                    )}
                  />
                )}
                {modal === "editApplication" && (
                  <ApplicationFields
                    application={data.apps.find(
                      (a) => a.id === path.split("/")[1],
                    )}
                  />
                )}
                {modal === "circle" && (
                  <>
                    <label>
                      Circle name
                      <input name="name" required />
                    </label>
                    <label>
                      General area
                      <input name="area" required />
                    </label>
                    <label>
                      Community rules
                      <textarea name="rules" required />
                    </label>
                  </>
                )}
                {modal === "join" && (
                  <label>
                    Invitation token
                    <input name="token" required />
                  </label>
                )}
                {modal === "settings" && (
                  <>
                    <label>
                      Household name
                      <input
                        name="name"
                        defaultValue={data.ctx.house.name}
                        required
                      />
                    </label>
                    <label>
                      Timezone
                      <select
                        name="timezone"
                        defaultValue={data.ctx.house.timezone}
                      >
                        {[
                          "America/Toronto",
                          "America/Vancouver",
                          "America/New_York",
                          "America/Los_Angeles",
                          "Europe/London",
                        ].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Currency
                      <select
                        name="currency"
                        defaultValue={data.ctx.house.currency}
                      >
                        {["CAD", "USD", "GBP"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                {modal === "emailPreference" && (
                  <label>
                    Email reminders
                    <select
                      name="enabled"
                      defaultValue={
                        data.preferences?.emailNotifications ? "yes" : "no"
                      }
                    >
                      <option value="yes">Enabled</option>
                      <option value="no">Disabled</option>
                    </select>
                  </label>
                )}
                {modal === "report" && (
                  <>
                    <label>
                      Subject
                      <input name="subject" required />
                    </label>
                    <label>
                      Details
                      <textarea name="detail" required />
                    </label>
                  </>
                )}
                {modal.startsWith("adjustCredit:") && (
                  <>
                    <input
                      type="hidden"
                      name="circle"
                      value={modal.split(":")[1]}
                    />
                    <input
                      type="hidden"
                      name="household"
                      value={modal.split(":")[2]}
                    />
                    <input
                      type="hidden"
                      name="reference"
                      value={adjustmentReference}
                    />
                    <label>
                      Adjustment in quarter hour units
                      <input
                        name="units"
                        type="number"
                        min="-400"
                        max="400"
                        required
                      />
                    </label>
                    <label>
                      Reason
                      <textarea name="reason" minLength={5} required />
                    </label>
                  </>
                )}
                {modal.startsWith("membership:") && (
                  <>
                    <input
                      type="hidden"
                      name="circle"
                      value={modal.split(":")[1]}
                    />
                    <input
                      type="hidden"
                      name="household"
                      value={modal.split(":")[2]}
                    />
                    <input
                      type="hidden"
                      name="operation"
                      value={modal.split(":")[3]}
                    />
                    <p>
                      Confirm {modal.split(":")[3].toLowerCase()} membership?
                    </p>
                  </>
                )}
                {["invite", "message"].includes(modal.split(":")[0]) && (
                  <>
                    <input
                      type="hidden"
                      name="id"
                      value={modal.split(":")[1]}
                    />
                    {modal.startsWith("message:") ? (
                      <label>
                        Message
                        <textarea name="body" required />
                      </label>
                    ) : (
                      <p>
                        Generate a single use invitation valid for 24 hours.
                      </p>
                    )}
                  </>
                )}
                {modal === "swap" && (
                  <>
                    <label>
                      Circle
                      <select name="circle">
                        {data.circles
                          .filter(
                            (c) =>
                              !path.includes("/members") ||
                              c.id === path.split("/")[1],
                          )
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Start (ISO date with timezone)
                      <input
                        name="start"
                        required
                        defaultValue={
                          requestDay ? requestDay + "T09:00:00Z" : ""
                        }
                        placeholder="2027-01-10T09:00:00Z"
                      />
                    </label>
                    <label>
                      Duration in minutes
                      <input
                        name="minutes"
                        type="number"
                        min="15"
                        max="720"
                        required
                        defaultValue="120"
                      />
                    </label>
                    <label>
                      Reason
                      <input name="reason" required />
                    </label>
                    <label>
                      General area
                      <input name="area" required />
                    </label>
                    <label>
                      Number of children
                      <input
                        name="children"
                        type="number"
                        min="1"
                        max="5"
                        defaultValue="1"
                        required
                      />
                    </label>
                    <label>
                      Care requirements without names
                      <textarea name="requirements" />
                    </label>
                    <label>
                      Save as
                      <select name="mode">
                        <option>Open</option>
                        <option>Draft</option>
                      </select>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="consent"
                        value="yes"
                        required
                      />{" "}
                      Guardian consent; no potentially contagious illness
                    </label>
                  </>
                )}
                {[
                  "propose",
                  "confirm",
                  "complete",
                  "cancel",
                  "publish",
                  "dispute",
                ].includes(modal.split(":")[0]) && (
                  <>
                    <input
                      type="hidden"
                      name="id"
                      value={modal.split(":")[1]}
                    />
                    {modal.startsWith("dispute:") ? (
                      <label>
                        Reason
                        <textarea name="reason" required minLength={5} />
                      </label>
                    ) : (
                      <p>Confirm this change to the care request.</p>
                    )}
                  </>
                )}
                {modal === "application" && (
                  <>
                    <label>
                      Registered provider
                      <select
                        name="providerId"
                        value={registeredProvider}
                        onChange={(e) => setRegisteredProvider(e.target.value)}
                      >
                        <option value="">External provider</option>
                        {data.providers
                          .filter((p) => data.registeredIds.includes(p.id))
                          .map((p) => (
                            <option value={p.id} key={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    {registeredProvider ? (
                      <input type="hidden" name="provider" value="" />
                    ) : (
                      <label>
                        Provider name
                        <input name="provider" required autoFocus />
                      </label>
                    )}
                    <label>
                      Facility type
                      <select name="type">
                        <option>Childcare centre</option>
                        <option>Nursery</option>
                        <option>Montessori</option>
                        <option>Home care</option>
                      </select>
                    </label>
                    <label>
                      Child
                      <select name="child">
                        {data.children.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                {modal === "child" && (
                  <>
                    <label>
                      Display name
                      <input name="name" required autoFocus />
                    </label>
                    <label>
                      Age
                      <input
                        name="age"
                        type="number"
                        min="0"
                        max="18"
                        required
                      />
                    </label>
                    <label>
                      Required start
                      <input name="startDate" type="date" required />
                    </label>
                    <label>
                      Monthly budget
                      <input name="budget" type="number" min="0" required />
                    </label>
                    <label>
                      Start time
                      <input
                        name="start"
                        type="time"
                        defaultValue="08:30"
                        required
                      />
                    </label>
                    <label>
                      End time
                      <input
                        name="end"
                        type="time"
                        defaultValue="17:00"
                        required
                      />
                    </label>
                    <label>
                      Required days
                      <input
                        name="days"
                        defaultValue="Mon,Tue,Wed,Thu,Fri"
                        required
                      />
                    </label>
                    <label>
                      Care type
                      <input
                        name="careType"
                        defaultValue="Centre care"
                        required
                      />
                    </label>
                    <label>
                      Travel preference
                      <input name="travel" />
                    </label>
                  </>
                )}
                {modal.startsWith("decision:") && (
                  <>
                    <input type="hidden" name="kind" value="decision" />
                    <input
                      type="hidden"
                      name="id"
                      value={modal.split(":")[1]}
                    />
                    <p>Choose how the provider receives your response.</p>
                    <label>
                      Response channel
                      <select name="channel" defaultValue="External record">
                        <option>External record</option>
                        <option>Platform</option>
                      </select>
                    </label>
                    <label>
                      Decision
                      <select name="decision">
                        <option>Accepted</option>
                        <option>Declined</option>
                        <option>Clarification requested</option>
                      </select>
                    </label>
                  </>
                )}
                {modal === "arrangement" && (
                  <>
                    <label>
                      Child
                      <select name="child">
                        {data.children.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Provider
                      <select name="provider">
                        {data.providers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Start date
                      <input type="date" name="startDate" required />
                    </label>
                    <label>
                      Days
                      <input
                        name="days"
                        defaultValue="Mon,Tue,Wed,Thu,Fri"
                        required
                      />
                    </label>
                    <label>
                      Start time
                      <input
                        name="start"
                        type="time"
                        required
                        defaultValue="09:00"
                      />
                    </label>
                    <label>
                      End time
                      <input
                        name="end"
                        type="time"
                        required
                        defaultValue="17:00"
                      />
                    </label>
                  </>
                )}
                {modal === "external" && (
                  <>
                    <input type="hidden" name="id" value={path.split("/")[1]} />
                    <label>
                      Start date
                      <input name="startDate" type="date" required />
                    </label>
                    <label>
                      Deadline with timezone (ISO)
                      <input
                        name="deadline"
                        required
                        placeholder="2027-01-10T17:00:00Z"
                      />
                    </label>
                    <label>
                      Monthly cost
                      <input
                        name="monthly"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                      />
                    </label>
                    <label>
                      Deposit
                      <input
                        name="deposit"
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue="0"
                        required
                      />
                    </label>
                    <label>
                      Additional fees
                      <input
                        name="fees"
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue="0"
                        required
                      />
                    </label>
                    <label>
                      Terms
                      <textarea name="terms" />
                    </label>
                    <label>
                      Provider contact
                      <input name="contact" />
                    </label>
                    <label>
                      Days (comma separated)
                      <input
                        name="days"
                        defaultValue="Mon,Tue,Wed,Thu,Fri"
                        required
                      />
                    </label>
                    <label>
                      Start time
                      <input
                        name="start"
                        type="time"
                        defaultValue="08:30"
                        required
                      />
                    </label>
                    <label>
                      End time
                      <input
                        name="end"
                        type="time"
                        defaultValue="17:00"
                        required
                      />
                    </label>
                  </>
                )}
                {(modal === "status" || modal === "archive") && (
                  <>
                    <input type="hidden" name="id" value={path.split("/")[1]} />
                    {modal === "status" && (
                      <label>
                        Status
                        <select name="status">
                          {[
                            "Researching",
                            "Applied",
                            "Waitlisted",
                            "Offer received",
                            "Accepted",
                            "Declined",
                            "Withdrawn",
                            "Expired",
                          ].map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    {modal === "archive" && <p>Archive this application?</p>}
                  </>
                )}
                <p role="alert">{error}</p>
                <button disabled={pending} className="primary">
                  {pending ? "Saving…" : "Save changes"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
function Coverage({
  child,
  offers,
  arrangements,
}: {
  child: Data["children"][number] | undefined;
  offers: Data["offers"];
  arrangements: Data["arrangements"];
}) {
  return (
    <>
      <div
        className="heatmap"
        role="img"
        aria-label="Weekly schedule showing confirmed, potential and uncovered care"
      >
        <div className="times">
          <span>08:00</span>
          <span>10:00</span>
          <span>12:00</span>
          <span>14:00</span>
          <span>16:00</span>
          <span>18:00</span>
        </div>
        {dayNames.map((d) => (
          <div className="daycol" key={d}>
            <b>{d}</b>
            <div className="daygrid">
              {Array.from({ length: 10 }, (_, i) => {
                const hour = 8 + i;
                const slot = (s: {
                  days: string[];
                  start: string;
                  end: string;
                }) =>
                  s.days.includes(d) &&
                  overlap(
                    hour * 60,
                    (hour + 1) * 60,
                    minutes(s.start),
                    minutes(s.end),
                  ) > 0;
                const confirmed = arrangements.some(
                  (a) => a.childId === child?.id && slot(a),
                );
                const required = child && slot(child);
                const potential = required && offers.some(slot);
                return (
                  <div
                    key={i}
                    className={
                      confirmed
                        ? "confirmed"
                        : potential
                          ? "potential"
                          : required
                            ? "gap"
                            : ""
                    }
                    title={
                      confirmed
                        ? "Confirmed coverage"
                        : potential
                          ? "Potential coverage"
                          : required
                            ? "Uncovered"
                            : "Outside required hours"
                    }
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="legend">
        <span>
          <i className="potential" />
          Potential
        </span>
        <span>
          <i className="confirmed" />
          Confirmed
        </span>
        <span>
          <i className="gap" />
          Uncovered
        </span>
      </div>
    </>
  );
}
function AppTable({
  apps,
  data,
  provider,
  selection,
  onSelect,
}: {
  apps: Data["apps"];
  data: Data;
  provider: (id: string) => string;
  selection?: string[];
  onSelect?: (id: string) => void;
}) {
  const [sort, setSort] = useState(false);
  const rows = [...apps].sort((a, b) =>
    sort ? provider(a.providerId).localeCompare(provider(b.providerId)) : 0,
  );
  const table = useTable({
    features: tableFeatures({}),
    data: rows,
    columns: [{ accessorKey: "providerId" }, { accessorKey: "status" }],
  });
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            {selection && <th>Select</th>}
            <th>
              <button onClick={() => setSort(!sort)}>Provider ↕</button>
            </th>
            <th>Child</th>
            <th>Status</th>
            <th>Queue position</th>
            <th>Deposit</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {table
            .getRowModel()
            .rows.map((row) => row.original)
            .map((a) => (
              <tr key={a.id}>
                {selection && (
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Select " + provider(a.providerId)}
                      checked={selection.includes(a.id)}
                      onChange={() => onSelect?.(a.id)}
                    />
                  </td>
                )}
                <td>
                  <Link className="providername" href={"/waitlists/" + a.id}>
                    <span className="providericon">
                      <Building2 size={16} />
                    </span>
                    {provider(a.providerId)}
                  </Link>
                </td>
                <td>{data.children.find((c) => c.id === a.childId)?.name}</td>
                <td>
                  <span
                    className={
                      "status " + (a.status === "Offer received" ? "amber" : "")
                    }
                  >
                    {a.status}
                  </span>
                </td>
                <td>
                  {a.position != null
                    ? `#${a.position} · ${a.confirmed || "Unconfirmed"}`
                    : "—"}
                </td>
                <td>
                  {a.deposit ? money(a.deposit, data.ctx.house.currency) : "—"}
                </td>
                <td>
                  <Link
                    href={"/waitlists/" + a.id}
                    aria-label="View application"
                  >
                    <ArrowUpRight size={16} />
                  </Link>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      {!apps.length && <p>No matching applications.</p>}
    </div>
  );
}

function Comparison({
  data,
  provider,
}: {
  data: Data;
  provider: (id: string) => string;
}) {
  const [childId, setChildId] = useState(data.children[0]?.id);
  const [weights, setWeights] = useState({ coverage: 50, cost: 30, start: 20 });
  const child = data.children.find((c) => c.id === childId);
  const offers = data.offers.filter(
    (o) =>
      o.status === "Pending" &&
      +new Date(o.deadline) > data.now &&
      data.apps.some((a) => a.id === o.applicationId && a.childId === childId),
  );
  return (
    <>
      <div className="sectionhead">
        <h2>Decision workspace</h2>
        <select
          aria-label="Child to compare"
          value={childId}
          onChange={(e) => setChildId(e.target.value)}
        >
          {data.children.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <p>
        Coverage measures overlapping required minutes. Cost scores compare
        monthly cost with budget. Start scores lose five points per day of
        delay.
      </p>
      <div className="actions priorities">
        {(["coverage", "cost", "start"] as const).map((k) => (
          <label key={k}>
            {k} priority · {weights[k]}
            <input
              type="range"
              min="0"
              max="100"
              value={weights[k]}
              onChange={(e) =>
                setWeights({ ...weights, [k]: Number(e.target.value) })
              }
            />
          </label>
        ))}
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Requirement</th>
              {offers.map((o) => (
                <th key={o.id}>
                  {provider(
                    data.apps.find((a) => a.id === o.applicationId)
                      ?.providerId || "",
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              "Compatibility score",
              "Coverage match",
              "Uncovered hours / week",
              "Monthly cost",
              "Deposit",
              "Additional fees",
              "Budget remaining",
              "Start date",
              "Start delay",
              "Days",
              "Hours",
            ].map((label, i) => (
              <tr key={label}>
                <th>{label}</th>
                {offers.map((o) => {
                  const r = child ? compare(child, o) : null;
                  const score = child ? compatibility(child, o, weights) : null;
                  return (
                    <td key={o.id}>
                      {
                        [
                          score?.score + "/100",
                          r?.percent + "%",
                          ((r?.uncovered || 0) / 60).toFixed(1),
                          money(o.monthly, data.ctx.house.currency),
                          money(o.deposit, data.ctx.house.currency),
                          money(o.fees, data.ctx.house.currency),
                          money(
                            (child?.budget || 0) - o.monthly,
                            data.ctx.house.currency,
                          ),
                          o.startDate,
                          score?.gap + " days",
                          o.days.join(", "),
                          o.start + "–" + o.end,
                        ][i]
                      }
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!offers.length && <p>No active offers for this child.</p>}
    </>
  );
}

function CreditChart({ credits }: { credits: Data["credits"] }) {
  const points = [...credits]
    .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
    .map((c) => ({
      date: format(new Date(c.createdAt), "MMM d"),
      credits: c.units / 4,
    }));
  if (!points.length) return null;
  return (
    <div className="creditchart" aria-label="Credit changes by transaction">
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={points}>
          <XAxis dataKey="date" stroke="var(--muted)" />
          <YAxis stroke="var(--muted)" />
          <Tooltip />
          <Bar dataKey="credits" fill="#91b58b" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChildFields({
  child: c,
}: {
  child: Data["children"][number] | undefined;
}) {
  if (!c) return <p>Child not found.</p>;
  return (
    <>
      <input type="hidden" name="id" value={c.id} />
      <label>
        Display name
        <input name="name" defaultValue={c.name} required />
      </label>
      <label>
        Age
        <input
          name="age"
          type="number"
          min="0"
          max="18"
          defaultValue={c.age}
          required
        />
      </label>
      <label>
        Required start
        <input
          name="startDate"
          type="date"
          defaultValue={c.startDate}
          required
        />
      </label>
      <label>
        Required days
        <input name="days" defaultValue={c.days.join(",")} required />
      </label>
      <label>
        Start time
        <input name="start" type="time" defaultValue={c.start} required />
      </label>
      <label>
        End time
        <input name="end" type="time" defaultValue={c.end} required />
      </label>
      <label>
        Monthly budget
        <input
          name="budget"
          type="number"
          min="0"
          step="0.01"
          defaultValue={c.budget / 100}
          required
        />
      </label>
      <label>
        Care type
        <input name="careType" defaultValue={c.careType} required />
      </label>
      <label>
        Travel preference
        <input name="travel" defaultValue={c.travel} />
      </label>
    </>
  );
}
function ApplicationFields({
  application: a,
}: {
  application: Data["apps"][number] | undefined;
}) {
  if (!a) return <p>Application not found.</p>;
  return (
    <>
      <input type="hidden" name="id" value={a.id} />
      <label>
        Application date
        <input type="date" name="applied" defaultValue={a.applied} required />
      </label>
      <label>
        Queue position
        <input
          type="number"
          min="1"
          name="position"
          defaultValue={a.position ?? ""}
        />
      </label>
      <label>
        Position confirmed on
        <input type="date" name="confirmed" defaultValue={a.confirmed ?? ""} />
      </label>
      <label>
        Deposit
        <input
          type="number"
          min="0"
          step="0.01"
          name="deposit"
          defaultValue={a.deposit / 100}
          required
        />
      </label>
      <label>
        Deposit status
        <select name="depositStatus" defaultValue={a.depositStatus}>
          {["Unpaid", "Paid", "Refunded"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Refundable
        <select name="refundable" defaultValue={a.refundable ? "yes" : "no"}>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </label>
      <label>
        Follow up date
        <input type="date" name="followUp" defaultValue={a.followUp ?? ""} />
      </label>
      <label>
        Expected availability
        <input type="date" name="expected" defaultValue={a.expected ?? ""} />
      </label>
      <label>
        Notes
        <textarea name="notes" defaultValue={a.notes} />
      </label>
    </>
  );
}
