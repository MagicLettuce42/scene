import { ArrowUpRight, Info, ChevronDown } from "lucide-react";
import { availabilityUrl, safeUrl, type Title, type Offer } from "../../lib/catalogue";
import { correctedOffers } from "../../lib/availability-corrections";
import { groupViewingOffers } from "../../lib/viewing-options";
import { ServiceMark } from "./catalogue-cards";
import ProviderSearch from "./provider-search";

function planName(o: Offer) {
  if (o.type === "sub") return "Subscription";
  return o.key === "bbc" ? "TV Licence required" : "Free · may have ads";
}

type Destination = { href: string; guide: boolean; offers: Offer[] };

// TMDB often supplies the same regional guide for every provider on a title.
function destinations(title: Title, offers: Offer[]) {
  const links = new Map<string, Destination>();
  for (const offer of offers) {
    const url = safeUrl(offer.url);
    const href = url || availabilityUrl(title);
    const guide =
      !url ||
      offer.linkKind === "guide" ||
      /(^|\.)(justwatch\.com|themoviedb\.org)$/.test(new URL(href).hostname);
    const link = links.get(href);
    if (link) {
      link.offers.push(offer);
      link.guide ||= guide;
    } else {
      links.set(href, { href, guide, offers: [offer] });
    }
  }
  return Array.from(links.values());
}

function serviceRow({ href, guide, offers }: Destination) {
  const marks = [...new Set(offers.map((o) => o.key))].slice(0, 2);
  const plans = [...new Set(offers.map(planName))];
  return (
    <a
      key={href}
      className={offers.length > 1 ? "film-service combined" : "film-service"}
      target="_blank"
      rel="noopener noreferrer"
      href={href}
    >
      <span className="film-service-marks">
        {marks.map((key) => (
          <ServiceMark key={key} serviceKey={key} />
        ))}
      </span>
      <span className="film-service-name">
        {plans.map((plan) => (
          <span key={plan}>
            <strong>
              {offers
                .filter((o) => planName(o) === plan)
                .map((o) => o.name)
                .join(" · ")}
            </strong>
            {plans.length > 1 && <small>{plan}</small>}
          </span>
        ))}
      </span>
      {plans.length === 1 && <small>{plans[0]}</small>}
      <span className="film-destination">
        {guide ? "View options" : "Open"}
        <ArrowUpRight size={17} />
      </span>
    </a>
  );
}

export default function WatchOptions({
  title,
  offers,
  selected,
  checking = false,
}: {
  title: Title;
  offers: Offer[];
  selected: string[];
  checking?: boolean;
}) {
  const { included } = groupViewingOffers(correctedOffers(title, offers), selected);
  if (checking && !included.length)
    return (
      <div className="film-services film-check" role="status">
        <span className="loading-shape" aria-hidden="true" />
        Checking services…
      </div>
    );
  if (!included.length)
    return (
      <div className="film-empty">
        <p>
          <Info size={18} />
          No confirmed options on your services.
        </p>
        {selected.includes("bbc") && <ProviderSearch query={title.name} />}
      </div>
    );
  const links = destinations(title, included);
  return (
    <div className="film-services" data-checking={checking || undefined}>
      {checking && <span className="sr-only" role="status">Checking services…</span>}
      {links.slice(0, 2).map(serviceRow)}
      {links.length > 2 && (
        <details>
          <summary className="film-line">
            {links.length - 2} more {links.length === 3 ? "option" : "options"}
            <ChevronDown className="film-caret" />
          </summary>
          {links.slice(2).map(serviceRow)}
        </details>
      )}
    </div>
  );
}
