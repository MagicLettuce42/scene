"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Download, LockKeyhole, LockKeyholeOpen, Plus, RefreshCw, RotateCcw } from "lucide-react";
import { sceneFetch } from "../../lib/auth/client";
import { servicesForRegion, type Title } from "../../lib/catalogue";
import { type Region } from "../../lib/region";
import { localDay } from "../../lib/scene-shelf";
import { cleanCost, formatMoney, nextRenewal, parseAmount, type ServiceCosts } from "../../lib/subscriptions";
import { monthlyCost, plannerPicks, planningMonths, planText, servicePlan, type PlannerService } from "../../lib/service-planner";
import { Poster, ServiceMark } from "./catalogue-cards";
import { useAccount } from "./scene-access";

type Props = { selected: string[]; region: Region; costs: ServiceCosts; titles: Title[] };
const toggle = (keys: string[], key: string) =>
  keys.includes(key) ? keys.filter(k => k !== key) : [...keys, key];

function download(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "Scene-service-plan.txt";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function ServicePlanner(props: Props) {
  const [version, reset] = useState(0);
  const account = useAccount();
  return <Scenario {...props} key={account.id + ":" + version} account={account.id} reset={() => reset(version + 1)} />;
}

function Scenario({ selected, region, costs, titles, account, reset }: Props & { account: string; reset: () => void }) {
  const [now, tick] = useState(() => new Date());
  const [refresh, setRefresh] = useState<Record<string, Title>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController | null>(null);
  const [overrides, setPrices] = useState<Record<string, string>>({});
  const [locked, setLocked] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [current, compare] = useState(false);
  const [budget, setBudget] = useState<number | null>(null);
  const [query, search] = useState("");
  const [count, show] = useState(6);
  const today = localDay(now);
  const months = useMemo(() => planningMonths(today), [today]);
  const providers = useMemo(() => servicesForRegion(region), [region]);
  const currency = region === "GB" ? "£" : "$";
  const money = (n: number) => formatMoney(n, region).replace(/\.00$/, "");
  const label = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Date(day + "T12:00:00").toLocaleDateString(region === "GB" ? "en-GB" : "en-US", options);
  const labels = months.map(month => label(month + "-01", { month: "short", year: "numeric" }));
  const candidates = useMemo(() => plannerPicks(titles.map(t => Object.hasOwn(refresh, t.id) ? refresh[t.id] : t),
    region, months, now), [titles, refresh, region, months, now]);
  const picks = useMemo(() => candidates.filter(p => !excluded.includes(p.title.id)), [candidates, excluded]);
  const stale = candidates.filter(p => p.reason === "Check availability");
  const rows = useMemo(() => providers.filter(s => selected.includes(s.key) || added.includes(s.key))
    .map(s => {
      const active = selected.includes(s.key);
      const saved = cleanCost(costs[s.key]);
      const stored = active || saved?.cycle === "month" ? saved : null;
      const raw = overrides[s.key] ?? (stored ? (stored.amount / 100).toFixed(2) : "");
      const amount = parseAmount(raw);
      const cost = amount === null ? null : { cycle: stored?.cycle ?? "month", ...stored, amount };
      const service: PlannerService | null = cost && { ...s, cost, current: active, locked: locked.includes(s.key) };
      return { ...s, raw, service, active, annual: stored?.cycle === "year", renewal: active && stored && nextRenewal(stored, today) };
    }), [providers, selected, added, costs, overrides, locked, today]);
  const services = useMemo(() => rows.flatMap(r => r.service ? [r.service] : []), [rows]);
  const missing = rows.length - services.length;
  const base = services.reduce((sum, s) => sum + (s.current ? monthlyCost(s) : 0), 0);
  const limit = budget ?? Math.ceil((base || 1500) / 100) * 100;
  const maximum = Math.max(3000, limit, Math.ceil(services.reduce((sum, s) => sum + monthlyCost(s), 0) / 100) * 100);
  const plans = useMemo(() => !missing && services.length ? servicePlan(services, picks) : null,
    [services, picks, missing]);
  const result = useMemo(() => plans?.(limit), [plans, limit]);
  const plan = current ? result?.baseline : result?.suggested;
  const difference = result?.suggested ? result.baseline.total - result.suggested.total : 0;
  const matches = candidates.filter(p => p.title.name.toLowerCase().includes(query.trim().toLowerCase()));
  const [edit, setEdit] = useState(() => !!missing || !rows.length || (typeof window !== "undefined" && window.innerWidth >= 1200));
  const [choose, setChoose] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1200);
  const min = result ? Math.ceil(result.minimum / 100) * 100 : 0;
  const addedOptions = providers.filter(s => !rows.some(r => r.key === s.key));

  useEffect(() => {
    const timer = window.setInterval(() => tick(new Date()), 60000);
    return () => { clearInterval(timer); request.current?.abort(); };
  }, []);

  async function check() {
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    let checked = 0;
    try {
      for (let i = 0; i < stale.length; i += 6) {
        const ids = stale.slice(i, i + 6).map(p => p.title.id);
        setNotice(`Checking ${i + 1}–${i + ids.length} of ${stale.length}…`);
        const response = await sceneFetch("/api/library/refresh", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }), signal: controller.signal,
        }, account);
        if (!response.ok) throw Error();
        const data: { titles: Title[] } = await response.json();
        if (controller.signal.aborted) return;
        const fresh = data.titles.filter(t => ids.includes(t.id));
        checked += fresh.length;
        tick(new Date());
        setRefresh(prev => ({ ...prev, ...Object.fromEntries(fresh.map(t => [t.id, t])) }));
      }
      setNotice(`Received ${checked} of ${stale.length} listings. Unverified titles stay outside the plan.`);
    } catch {
      if (!controller.signal.aborted) setNotice("Couldn’t finish checking. Try again to check the remaining titles.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function changeLimit(n: number) { setBudget(n); compare(false); }
  const hasListings = !!result?.possible;
  const covered = plan ? picks.length - plan.missed.length : 0;
  return (
    <div className="service-planner">
      <div className="sp-line sp-header">
        <div><h3>Service planner</h3><small>{labels[0]} – {labels[2]}</small></div>
        <button onClick={reset}><RotateCcw size={15} />Reset</button>
      </div>
      <div className="sp-layout">
        <section className="sp-overview" aria-label="Estimated costs">
          {result && hasListings ? <>
            <div className="sp-switch">
              <button aria-pressed={!current} onClick={() => compare(false)}>
                Suggested plan<b>{result.suggested ? money(result.suggested.total) : "Over limit"}</b>
              </button>
              <button aria-pressed={current} onClick={() => compare(true)}>
                Current setup<b>{money(result.baseline.total)}</b>
              </button>
            </div>
            <div className="sp-result" role="status">
              <div>
                <small>Three-month estimate</small>
                {plan ? <>
                  <strong>{money(plan.total)}</strong>
                  <span>{current ? (base > limit ? "Above monthly limit" : money(base) + " / month") :
                    difference ? money(Math.abs(difference)) + (difference > 0 ? " less" : " more") : "Same cost"}</span>
                  <div>{covered} of {picks.length} titles covered</div>
                </> : <><h4>Above your limit</h4>Fixed services cost {money(result.fixedCost)} a month.</>}
              </div>
              <div className="sp-fan" aria-hidden="true">
                {picks.slice(0, 3).map(p => <div key={p.title.id}><Poster title={p.title} decorative /></div>)}
              </div>
            </div>
          </> : result ? <div className="sp-intro">
            <h4>{picks.length ? "No matching listings yet" : "Choose your titles"}</h4>
            {picks.length ? "Check availability or try another service before making a plan." :
              "Choose an unwatched film or series from your watchlist."}
          </div> : <div className="sp-intro">
            <h4>{missing ? "Add your prices" : "Choose a service"}</h4>
            {missing ? "Enter each price to compare your setup with a three-month plan. Enter 0 for free services." :
              "Try a service and price below to see what it covers."}
          </div>}
          <div className="sp-caveat">Estimates assume current listings continue. Check availability and renewals before switching.</div>
        </section>
        <div className="sp-options">
          <div className="sp-line"><label htmlFor="sp-budget">Monthly limit</label><output>{money(limit)}</output></div>
          <input id="sp-budget" type="range" aria-valuetext={money(limit)} min={0} max={maximum / 100}
            value={limit / 100} onChange={e => changeLimit(Number(e.target.value) * 100)} />
          <div className="sp-line sp-scale"><span>{currency}0</span><span>{money(maximum)}</span></div>
          <button className="sp-toggle" aria-expanded={edit} onClick={() => setEdit(!edit)}>
            Services & prices <span>{missing ? missing + " unpriced" : rows.length}</span><ChevronDown size={17}/>
          </button>
          {edit && <div className="sp-edit">
            <p>Prices here apply only to this plan. Lock a service to keep it every month. Annual plans stay active.</p>
            {rows.map(r => {
              const fixed = r.annual || (r.active && r.service?.cost.amount === 0);
              return <div key={r.key} className="sp-row">
                <ServiceMark serviceKey={r.key} small />
                <div><b>{r.name}</b><small>{r.active ? "Current" : "Optional"} · {r.annual ? "Yearly" : "Monthly"}</small>
                  {r.renewal && <small>Renews {label(r.renewal, { day: "numeric", month: "short" })}</small>}
                </div>
                <label>{currency}<input aria-label={r.name + (r.annual ? " yearly price" : " monthly price")}
                  inputMode="decimal" placeholder="0.00" maxLength={7} autoComplete="off" value={r.raw}
                  aria-invalid={!!r.raw && !r.service} onChange={e => {
                    setPrices({ ...overrides, [r.key]: e.target.value }); compare(false);
                  }}/></label>
                <button disabled={fixed} aria-label={"Keep " + r.name + " every month"}
                  aria-pressed={fixed || locked.includes(r.key)} onClick={() => {
                    setLocked(toggle(locked, r.key)); compare(false);
                  }}>{fixed || locked.includes(r.key) ? <LockKeyhole size={17}/> : <LockKeyholeOpen size={17}/>}</button>
                {!r.service && r.raw && <small className="sp-error">Enter a price from 0 to 9999.99 with up to two decimals.</small>}
                {!r.active && <button className="sp-remove" aria-label={"Remove " + r.name} onClick={() => {
                  setAdded(added.filter(k => k !== r.key)); setLocked(locked.filter(k => k !== r.key)); compare(false);
                }}>Remove</button>}
              </div>;
            })}
            {!!addedOptions.length && <select value="" aria-label="Try another service" onChange={e => {
              setAdded([...added, e.target.value]); compare(false);
            }}>
              <option disabled value="">Try another service</option>
              {addedOptions.map(s => <option key={s.key} value={s.key}>{s.name}</option>)}
            </select>}
          </div>}
          <button className="sp-toggle" aria-expanded={choose} onClick={() => setChoose(!choose)}>
            Watchlist <span>{picks.length} selected</span><ChevronDown size={17}/>
          </button>
          {choose && <div className="sp-picker">
            <div className="sp-line">
              <button onClick={() => { setExcluded([]); compare(false); }}>Select all</button>
              <button onClick={() => { setExcluded(candidates.map(p => p.title.id)); compare(false); }}>Clear all</button>
            </div>
            {candidates.length > 6 && <input type="search" aria-label="Search watchlist" placeholder="Find a title"
              value={query} onChange={e => { search(e.target.value); show(6); }}/>}
            <div className="sp-tiles">
              {matches.slice(0, count).map(p => {
                const on = !excluded.includes(p.title.id);
                return <button key={p.title.id} aria-pressed={on} aria-label={p.title.name}
                  onClick={() => { setExcluded(toggle(excluded, p.title.id)); compare(false); }}>
                  <span><Poster title={p.title} decorative/>{on ? <Check/> : <Plus/>}</span>
                  {p.title.name}
                  <small>{p.reason || providers.filter(s => p.keys.includes(s.key)).map(s => s.name).join(", ")}</small>
                </button>;
              })}
            </div>
            {!matches.length && !!candidates.length && <p>No matching titles.</p>}
            {matches.length > count && <button onClick={() => show(count + 12)}>Show more titles</button>}
          </div>}
          {!candidates.length && <p>Save an unwatched film or series to plan around it.</p>}
          {!!candidates.length && !picks.length && <p>Select a title to start planning.</p>}
          {(!!stale.length || busy) && <button className="sp-check" disabled={busy} onClick={check}>
            <RefreshCw size={15}/>{busy ? "Checking…" : "Check availability (" + stale.length + ")"}
          </button>}
          {notice && <p role="status">{notice}</p>}
          <p>Your plan resets when you leave this view. Scene never changes your subscriptions.</p>
        </div>
        <div className="sp-timeline">
          {result && picks.length > 0 && (!plan || !!plan.missed.length) && (
            <div className="sp-outside">
              <h4>{plan ? "Outside this plan" : "Unlock a service or raise the limit"}</h4>
              {plan && <ul>{plan.missed.map(p => {
                const priced = services.some(s => p.keys.includes(s.key));
                const where = providers.filter(s => p.keys.includes(s.key)).map(s => s.name).join(", ");
                return <li key={p.title.id}>{p.title.name}
                  <small>{p.reason || (!priced ? "Try adding " + where :
                    current ? "Available through " + where : "Over budget · " + where)}</small>
                </li>;
              })}</ul>}
              {current ? <button onClick={() => compare(false)}>See suggestion</button> :
                min > limit && <button onClick={() => changeLimit(min)}>
                  Try {money(min)}/mo{result.possible ? " for " + result.possible + (result.possible === 1 ? " title" : " titles") : ""}
                </button>}
            </div>
          )}
          {plan && hasListings && <><div className="sp-line sp-actions">
            <h4>Month by month</h4>
            <button onClick={() => download(planText(plan, labels, region, limit, current))}>
              <Download size={15}/>Download plan
            </button>
          </div>
          {plan.months.map((m, i) => <div className="sp-month" key={months[i]}>
            <div className="sp-line"><b>{labels[i]}</b><strong>{money(m.cost)}</strong></div>
            <div>{m.actions.join(" · ")}</div>
            <div className="sp-movies">
              {m.picks.map(p => <span key={p.title.id}><Poster title={p.title} decorative/>
                <span>{p.title.name}{p.arrival && <small>From {label(p.arrival, {day: "numeric", month: "short"})}</small>}</span>
              </span>)}
              {!m.picks.length && <small>No new picks this month</small>}
            </div>
          </div>)}</>}
          <details><summary>How the plan works</summary>
            <p>Scene covers as many selected titles as it can, then minimises total cost. Ties favour fewer switches and earlier viewing. Each title appears once.</p>
            <p>The next three full months use your prices and a monthly equivalent for annual plans. Actual bills depend on renewal dates. Locks apply to the suggestion only.</p>
            <p>Listings checked in the last 24 hours and dated streaming arrivals in your region count. Rentals and purchases don’t. Future availability can change.</p>
          </details>
        </div>
      </div>
    </div>
  );
}
