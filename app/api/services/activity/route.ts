import { regionalHandler } from "../../../../lib/region-server";
import { requireSceneMember } from "../../../../lib/auth/server";
import { parseActivityQuery, serviceActivity,readDepartures,activityEntries } from "../../../../lib/service-activity";
async function handleGET(req: Request) {
  const access = await requireSceneMember(req);
  if (access.error) return access.error;
  const options = parseActivityQuery(new URL(req.url).searchParams);
  if (!options) return Response.json({ error: "Invalid service filters." }, { status: 400 });
  try {
    if(options.mode==="leaving"&&new URL(req.url).searchParams.get("dates")==="1"){
      const feed=await readDepartures(access.client);
      return Response.json({departures:activityEntries(feed.entries,"leaving",options.selected)},{headers:{"Cache-Control":"private, max-age=300"}});
    }
    return Response.json(await serviceActivity(options.mode, options.selected, access.client), {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  } catch {
    return Response.json(
      { error: "These service updates could not load. Please try again." },
      { status: 503 },
    );
  }
}

export const GET = regionalHandler(handleGET);
