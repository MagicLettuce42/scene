import { requireSceneMember } from "../../../../lib/auth/server";
import { igdbFrames } from "../../../../lib/igdb";
import { tmdbFrames } from "../../../../lib/tmdb";

// Only public catalogue IDs cross this boundary. Never accept pixels, URLs or
// image descriptors. A provider outage must not prevent ordinary name search.
export async function GET(request: Request) {
  const access = await requireSceneMember(request);
  if (access.error) return access.error;
  const params = new URL(request.url).searchParams;
  const ids = [...new Set(params.getAll("id"))];
  const headers = { "Cache-Control": "private, no-store" };
  if (Array.from(params.keys()).some(k => k !== "id") || !ids.length || ids.length > 3 ||
      ids.some(id => !/^(?:tmdb-(?:movie|tv)|igdb)-[1-9]\d{0,9}$/.test(id))) {
    return Response.json({ error: "Choose up to three catalogue titles." }, { status: 400, headers });
  }
  // An empty gallery and a provider failure give different evidence. Tell
  // clients when even one lookup failed without exposing provider details.
  let incomplete = false;
  const [games, films] = await Promise.all([
    igdbFrames(ids.filter(id => id.startsWith("igdb-"))).catch(() => { incomplete = true; return {}; }),
    Promise.all(ids.filter(id => id.startsWith("tmdb-")).map(async id =>
      [id, await tmdbFrames(id).catch(() => { incomplete = true; return []; })] as const)),
  ]);
  const frames = { ...games, ...Object.fromEntries(films) };
  // An IGDB title can legitimately have no screenshots.
  for (const id of ids) frames[id] ??= [];
  return Response.json({ frames, incomplete: incomplete || undefined }, { headers });
}
