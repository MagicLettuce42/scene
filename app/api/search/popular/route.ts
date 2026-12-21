import { requireSceneMember } from "../../../../lib/auth/server";
import { popularGames } from "../../../../lib/igdb";
import { regionalHandler } from "../../../../lib/region-server";
import { popularScreens } from "../../../../lib/tmdb";

export const GET = regionalHandler(async request => {
  const access = await requireSceneMember(request);
  if (access.error) return access.error;
  const params = new URL(request.url).searchParams;
  const headers = { "Cache-Control": "private, no-store" };
  if ([...params.keys()].some(key => key !== "region" && key !== "gaming") ||
      params.getAll("gaming").length !== 1 || !["0", "1"].includes(params.get("gaming")!))
    return Response.json({ error: "Choose whether to include games." }, { status: 400, headers });
  const gaming = params.get("gaming") === "1";
  const [screen, games] = await Promise.all([
    popularScreens().catch(() => []), gaming ? popularGames().catch(() => []) : [],
  ]);
  if (!screen.length && !games.length)
    return Response.json({ error: "Popular titles are unavailable." }, { status: 503, headers });
  return Response.json({ titles: screen, games }, { headers });
});
