import { requireSceneMember } from "../../../lib/auth/server";

async function friends(req: Request) {
  const auth = await requireSceneMember(req);
  if (auth.error) return auth.error;
  const respond = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  const input = (req.method === "GET" ? { action: "list" } : await req.json().catch(() => null)) as {
    action: string;
  } | null;
  if (
    !input ||
    !["list", "invite", "cancel", "accept", "follow", "compare", "recommend", "withdraw", "remove"].includes(
      input.action,
    ) ||
    JSON.stringify(input).length > 1000
  )
    return respond({ error: "Invalid request." }, 400);
  const { data, error } = await auth.client.rpc("scene_friends", { p_action: input.action, p_data: input });
  if (error)
    return respond(
      {
        error:
          input.action === "accept"
            ? "Check the code. It may have expired or already been used."
            : "Couldn’t update friends. Please try again.",
      },
      400,
    );
  return respond(data);
}
export const GET = friends,
  POST = friends;
