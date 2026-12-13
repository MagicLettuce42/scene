"use client";
import { useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { services, type Title } from "../../lib/catalogue";
import { formatMoney, pauseImpact, type SubscriptionSummaryData } from "../../lib/subscriptions";
import type { Region } from "../../lib/region";
import { ServiceMark, Poster } from "./catalogue-cards";

export default function ServiceComparison({
  summary,
  region,
  open,
}: {
  summary: SubscriptionSummaryData;
  region: Region;
  open: (t: Title) => void;
}) {
  const [paused, setPaused] = useState<string[]>([]);
  const { lost, retained, remaining, saving, annual, unpriced } = pauseImpact(summary, paused);
  const selected = summary.rows.filter((r) => paused.includes(r.service.key));
  const remainingPriced = summary.priced - selected.length + unpriced;
  const hasEstimate = remainingPriced > 0 || selected.length === summary.rows.length;
  const money = (amount: number) => formatMoney(amount, region);
  function entry(t: Title, label: string) {
    return (
      <button className="impact-title" key={t.id} onClick={() => open(t)}>
        <span className="scene-thumbnail" aria-hidden="true">
          <Poster title={t} decorative />
        </span>
        <span>
          <strong>{t.name}</strong>
          <small>{label}</small>
        </span>
        <ChevronRight size={17} />
      </button>
    );
  }
  return (
    <div className="service-compare">
      <div className="sub-total" aria-live="polite">
        <small>{summary.priced === summary.rows.length ? "Monthly equivalent" : "Known monthly cost"}</small>
        <strong>{hasEstimate ? money(Math.round(annual / 12)) : "Prices needed"}</strong>
        {summary.priced > 0 && (
          <span>
            {hasEstimate && money(annual) + " a year"}
            {saving > 0 && (hasEstimate ? " · " : "") + money(saving) + " less per year"}
          </span>
        )}
        {summary.priced < summary.rows.length && (
          <span>
            Based on {summary.priced} of {summary.rows.length} prices
          </span>
        )}
      </div>
      <h3>What if you paused…</h3>
      <p>Try one or more services. Your subscriptions and Scene settings stay as they are.</p>
      <div className="pause-services" role="group" aria-label="Services to simulate pausing">
        {summary.rows.map(({ service, cost }) => {
          const active = paused.includes(service.key);
          return (
            <button
              key={service.key}
              aria-pressed={active}
              onClick={() =>
                setPaused(active ? paused.filter((k) => k !== service.key) : [...paused, service.key])
              }
            >
              <ServiceMark serviceKey={service.key} />
              <span>
                {service.name}
                <small>
                  {cost
                    ? money(cost.amount) + (cost.cycle === "month" ? " monthly" : " yearly")
                    : "Price unknown"}
                </small>
              </span>
              <span aria-hidden="true">{active && <Check size={16} />}</span>
            </button>
          );
        })}
      </div>
      {selected.length > 0 && (
        <>
          <div className="impact-summary" role="status">
            <strong>
              {summary.covered
                ? remaining +
                  " of " +
                  summary.covered +
                  (summary.covered === 1 ? " saved title still available" : " saved titles still available")
                : "No matching saved titles"}
            </strong>
            {summary.covered > 0 && (
              <div>
                <span style={{ width: (100 * remaining) / summary.covered + "%" }} />
              </div>
            )}
            {unpriced > 0 && <p>Unknown prices are excluded from the estimate.</p>}
          </div>
          {lost.length > 0 && (
            <>
              <h4>No longer covered · {lost.length}</h4>
              {lost.map((t) => entry(t, "No other selected service"))}
            </>
          )}
          {retained.length > 0 && (
            <>
              <h4>Still available elsewhere · {retained.length}</h4>
              {retained.map(({ title, providers }) =>
                entry(title, providers.map((k) => services.find((s) => s.key === k)?.name).join(" · ")),
              )}
            </>
          )}
          <p>
            Estimates use a full year at your entered prices. Actual billing depends on your renewal dates.
            Availability is based on saved listings for unwatched titles.
          </p>
          <button className="reset-comparison" onClick={() => setPaused([])}>
            Reset comparison
          </button>
        </>
      )}
    </div>
  );
}
