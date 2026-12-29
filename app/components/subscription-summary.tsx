"use client";
import { useState } from "react";
import { ChevronDown, Check, Wallet, X, ArrowUpRight } from "lucide-react";
import { type ServiceCost, subscriptionSummary, parseAmount, formatMoney } from "../../lib/subscriptions";
import { type Region } from "../../lib/region";
import { type Title } from "../../lib/catalogue";
import { validCalendarDate } from "../../lib/episode-calendar";
import { localDay } from "../../lib/scene-shelf";
import { findFeedback } from "../../lib/preferences";
import type { HubProps } from "./scene-items";
import ServicePlanner from "./service-planner";
import ServiceComparison from "./service-comparison";
import { ServiceMark } from "./catalogue-cards";

type Props = {
  library: Pick<
    HubProps["library"],
    "selected" | "region" | "serviceCosts" | "setServiceCost" | "saved" | "feedback"
  >;
  open: (title: Title) => void;
};
const dayLabel = (day: string, region: Region) =>
  new Date(day + "T12:00:00").toLocaleDateString(region === "GB" ? "en-GB" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function CostForm({
  cost,
  region,
  save,
  close,
}: {
  cost: ServiceCost | null;
  region: Region;
  save: (value: ServiceCost | null) => void;
  close: () => void;
}) {
  const [amount, setAmount] = useState(cost ? (cost.amount / 100).toFixed(2) : "");
  const [cycle, setCycle] = useState<ServiceCost["cycle"]>(cost?.cycle || "month");
  const [renewal, setRenewal] = useState(cost?.renewal || "");
  const parsed = parseAmount(amount);
  const valid = parsed !== null && (!renewal || validCalendarDate(renewal));
  return (
    <form
      className="cost-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) save({ amount: parsed, cycle, ...(renewal ? { renewal } : {}) });
      }}
    >
      <div>
        <label>
          Price ({region === "GB" ? "£" : "$"})
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            maxLength={7}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </label>
        <label>
          Billing cycle
          <select value={cycle} onChange={(e) => setCycle(e.target.value as ServiceCost["cycle"])}>
            <option value="month">Monthly</option>
            <option value="year">Yearly</option>
          </select>
        </label>
      </div>
      {amount && parsed === null && <p role="alert">Enter an amount from 0 to 9999.99.</p>}
      <label>
        Renewal date (optional)
        <input
          type="date"
          min="1900-01-01"
          max="2100-12-31"
          value={renewal}
          onChange={(e) => setRenewal(e.target.value)}
        />
      </label>
      <div>
        <button className="scene-primary" disabled={!valid}>
          <Check size={16} />
          Save price
        </button>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
      {cost && (
        <button type="button" onClick={() => save(null)}>
          Remove price &amp; date
        </button>
      )}
    </form>
  );
}
export default function SubscriptionSummary({ library, open }: Props) {
  const [expanded, setExpanded] = useState(false),
    [section, setSection] = useState("Overview"),
    [editing, setEditing] = useState(""),
    [view, setView] = useState(""),
    [notice, setNotice] = useState("");
  const { region, selected, serviceCosts, saved, feedback } = library;
  const tab = selected.length ? section : "Service planner";
  const today = localDay(new Date());
  const unwatched = saved.filter((t) => {
    const f = findFeedback(feedback, t);
    return !f?.hidden && !f?.watched;
  });
  const summary = subscriptionSummary(region, selected, serviceCosts, unwatched, today);
  const { rows, annual, monthly, priced, covered, overlap } = summary;
  return (
    <section className="sub-summary" aria-label="Subscription dashboard">
      <button className="sub-heading" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <Wallet size={22} />
        <span>
          <strong>My subscriptions</strong>
          <small>
            {rows.length ? `${covered} saved ${covered === 1 ? "title" : "titles"} on ${rows.length} ${rows.length === 1 ? "service" : "services"}`
              : "Try Service planner"}
          </small>
        </span>
        <ChevronDown size={19} />
      </button>
      {expanded && (
        <div className="sub-body">
          {selected.length > 0 && (
            <div className="scene-segments" role="group" aria-label="Subscription view">
              {["Overview", "Test a pause", "Service planner"].map(label => (
                <button key={label} aria-pressed={tab === label} onClick={() => setSection(label)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === "Service planner" ? (
            <ServicePlanner key={selected.join(",")} region={region} selected={selected}
              costs={serviceCosts} titles={unwatched} />
          ) : tab === "Test a pause" ? (
            <ServiceComparison summary={summary} region={region} open={open} />
          ) : (
            <>
              <div className="sub-total">
                <small>{priced ? "Monthly equivalent" : "Track your streaming spend"}</small>
                {priced ? (
                  <>
                    <strong>{formatMoney(monthly, region)}</strong>
                    <span>
                      {formatMoney(annual, region)} a year · {priced} of {rows.length} priced
                    </span>
                  </>
                ) : (
                  <span>Add the prices you pay. Enter 0 for a free service.</span>
                )}
              </div>
              <p>
                Prices and estimated renewal dates are private to your Scene account. Only selected services
                count towards your total.
              </p>
              {notice && <p role="status">{notice}</p>}
              {rows.map(({ service, cost, matches, only, renewal }) => (
                <article key={service.key}>
                  <button
                    className="sub-line"
                    aria-expanded={editing === service.key}
                    onClick={() => {
                      setEditing(editing === service.key ? "" : service.key);
                      setView("");
                      setNotice("");
                    }}
                  >
                    <ServiceMark serviceKey={service.key} />
                    <span>
                      <strong>{service.name}</strong>
                      {(renewal || !matches.length) && (
                        <small>
                          {renewal
                            ? "Renews " + (renewal === today ? "today" : dayLabel(renewal, region))
                            : "No saved titles"}
                        </small>
                      )}
                    </span>
                    <b>
                      {cost
                        ? formatMoney(cost.amount, region) + (cost.cycle === "year" ? " / yr" : " / mo")
                        : "Add price"}
                    </b>
                    {editing === service.key ? <X size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {editing === service.key && (
                    <CostForm
                      cost={cost}
                      region={region}
                      close={() => setEditing("")}
                      save={(value) => {
                        if (library.setServiceCost(region, service.key, value)) {
                          setEditing("");
                          setNotice(service.name + (value ? " price saved" : " price removed"));
                        } else setNotice("Couldn’t save that price. Please try again.");
                      }}
                    />
                  )}
                  {matches.length > 0 && (
                    <>
                      <button
                        className="sub-list"
                        aria-expanded={view === service.key}
                        onClick={() => {
                          setView(view === service.key ? "" : service.key);
                          setEditing("");
                        }}
                      >
                        {matches.length} saved · {only} only here <ChevronDown size={15} />
                      </button>
                      {view === service.key &&
                        matches.map(({ title, keys }) => (
                          <button className="sub-title" key={title.id} onClick={() => open(title)}>
                            <span>
                              {title.name}
                              <small>
                                {keys.length === 1
                                  ? "Only here"
                                  : "Also on " +
                                    rows
                                      .filter(
                                        (r) => r.service.key !== service.key && keys.includes(r.service.key),
                                      )
                                      .map((r) => r.service.name)
                                      .join(", ")}
                              </small>
                            </span>
                            <ArrowUpRight size={16} />
                          </button>
                        ))}
                    </>
                  )}
                </article>
              ))}
              <p>
                {overlap > 0 && (
                  <>
                    {overlap} saved {overlap === 1 ? "title appears" : "titles appear"} on more than one
                    service.{" "}
                  </>
                )}
                Coverage uses the latest saved listings for unwatched titles. “Only here” compares your selected
                services.
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
