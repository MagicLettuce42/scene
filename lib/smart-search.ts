import { parseSearchIntent, suggestSpelling } from "./search-intent";
import { searchCatalogue } from "./server-catalogue";
import { discoveryQuery } from "./discovery-queries";
import { filterTitles, type Title } from "./catalogue";
import { browseTMDB, relatedTMDB, hasTMDB, type SearchOptions } from "./tmdb";
import { titles } from "./catalogue";
import { games } from "./gaming";
import { requestServices } from "./request-services";
const names = new Set([...titles.map((t) => t.name), ...games.map((g) => g.name)]);
export async function smartSearch(
  q: string,
  page: number,
  params: URLSearchParams,
  options: SearchOptions = {},
) {
  const discovery = discoveryQuery(q);
  if (discovery?.type === "screen" && !options.preview) {
    const filters = requestServices(params);
    const interpretation = "titles like “" + discovery.seed + "” on your services";
    const empty = {
      titles: [] as Title[],
      page,
      hasMore: false,
      matchedCount: 0,
      interpretation,
      message: null,
    };
    if (!filters) return { ...empty, emptyReason: "services" };
    if (!hasTMDB()) throw Error("Live discovery is temporarily unavailable.");
    const eligible = (title: Title) =>
      filterTitles([title], {
        kind: "all",
        genre: "all",
        offer: filters.offer,
        provider: "all",
        mine: true,
        selected: filters.selected,
      }).length > 0;
    const data = await relatedTMDB(discovery, page, {
      ...options,
      onTitle: (title, index) => {
        if (eligible(title)) options.onTitle?.(title, index);
      },
    });
    if (!data) return { ...empty, emptyReason: "seed" };
    return {
      ...data,
      titles: data.titles.filter(eligible),
      matchedCount: data.titles.length,
      interpretation,
      emptyReason: data.titles.length ? "services" : "similar",
    };
  }
  const intent = parseSearchIntent(q);
  if (intent && !options.preview) {
    const filters = requestServices(params);
    if (!filters || (intent.service && !filters.selected.includes(intent.service)))
      return {
        titles: [],
        page,
        hasMore: false,
        interpretation: intent.label,
        matchedCount: 0,
        emptyReason: "services",
        message: null,
      };
    if (!hasTMDB()) throw Error("Live discovery is temporarily unavailable.");
    const maxRuntime = intent.minutes && intent.strictLimit ? intent.minutes - 1 : intent.minutes;
    if (maxRuntime === 0)
      return {
        titles: [],
        page,
        hasMore: false,
        interpretation: intent.label,
        matchedCount: 0,
        emptyReason: "runtime",
        message: null,
      };
    const data = await browseTMDB({
      kind: intent.kind,
      page,
      provider: intent.service || "all",
      selected: filters.selected,
      mine: true,
      offer: filters.offer,
      genre: intent.genre,
      sort: "recommended",
      maxRuntime,
    });
    if (options.signal?.aborted) throw new DOMException("Search cancelled", "AbortError");
    const matches = data.titles.filter(
      (t) => !maxRuntime || (typeof t.runtime === "number" && t.runtime > 0 && t.runtime <= maxRuntime),
    );
    return {
      ...data,
      titles: matches,
      interpretation: intent.label,
      matchedCount: matches.length,
      emptyReason: "services",
    };
  }
  const data = await searchCatalogue(q, page, options);
  for (const t of data.titles) {
    if (names.size > 2000) break;
    names.add(t.name);
  }
  return {
    ...data,
    matchedCount: data.titles.length,
    suggestion: page === 1 ? suggestSpelling(q, [...names]) : null,
  };
}
