"use client";
import { useState, useEffect } from "react";
import { ChevronRight, Check, UserPlus, UsersRound } from "lucide-react";
import { sceneFetch } from "../../lib/auth/client";
import PickTogether from "./pick-together";
import type { HubProps } from "./scene-items";
import type { Title } from "../../lib/catalogue";

type Friend = {
  id: string;
  name: string;
  following: boolean;
  sharing: boolean;
  sharedByThem: boolean;
  receiving: boolean;
  common: string[];
};
type FriendPick = { id: string; friendId: string; name: string; key: string; mine: boolean };
type Data = { friends: Friend[]; picks: FriendPick[]; invite: string | null };
const keyOf = (t: Title) => t.kind + ":" + t.tmdbId;
async function request(action: string, args: Record<string, unknown>, signal?: AbortSignal) {
  const res = await sceneFetch(
    "/api/friends",
    action === "list"
      ? { signal }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...args }),
        },
  );
  const next = (await res.json()) as Data & { error?: string };
  if (!res.ok) throw Error(next.error || "Friends couldn’t load.");
  return next;
}
export default function Friends({ library, open }: { library: Pick<HubProps["library"], "saved" | "feedback" | "region" | "selected" | "plans" | "addPlans">; open: (t: Title) => void }) {
  const {saved, feedback, region, selected} = library;
  const [data, setData] = useState<Data>(),
    [pending, setPending] = useState(true),
    [message, setMessage] = useState(""),
    [confirm, setConfirm] = useState("");
  const options = saved.filter((t) => t.tmdbId);
  async function load(action = "list", args: Record<string, unknown> = {}) {
    setPending(true);
    setMessage("");
    try {
      const next = await request(action, args);
      setData(next);
      setConfirm("");
      if (action === "recommend") setMessage("Recommendation shared.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Try again in a moment.");
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    const ac = new AbortController();
    void request("list", {}, ac.signal)
      .then((next) => {
        if (!ac.signal.aborted) setData(next);
      })
      .catch((e) => {
        if (!ac.signal.aborted) setMessage(e.message || "Couldn’t load friends.");
      })
      .finally(() => {
        if (!ac.signal.aborted) setPending(false);
      });
    return () => ac.abort();
  }, []);
  function view(p: FriendPick) {
    const [type, id] = p.key.split(":");
    open(
      options.find((t) => keyOf(t) === p.key) || {
        id: "tmdb-" + (type === "movie" ? "movie" : "tv") + "-" + id,
        name: p.name,
        kind: type === "movie" ? "movie" : "series",
        tmdbId: Number(id),
        genres: [],
        year: null,
        summary: "",
        poster: null,
        offers: [],
        dataSource: "tmdb",
      },
    );
  }
  return (
    <div className="friends">
      <p>Share film and TV recommendations with friends. Your notes, ratings and activity stay private.</p>
      {message && <p role="status">{message}</p>}
      {!data &&
        (pending ? (
          <p>Loading friends…</p>
        ) : (
          <button className="scene-row-link" onClick={() => load()}>
            Try again
          </button>
        ))}
      {data && (
        <fieldset disabled={pending}>
          {data.friends.map((f) => {
            const picks = data.picks.filter((p) => p.friendId === f.id),
              incoming = picks.filter((p) => !p.mine),
              sent = picks.filter((p) => p.mine);
            const choices = options.filter((t) => !sent.some((p) => p.key === keyOf(t)));
            const common = options.filter((t) => f.common.includes(keyOf(t)));
            return (
              <article key={f.id}>
                <header>
                  <span>{f.name.slice(0, 1).toUpperCase()}</span>
                  <h3>{f.name}</h3>
                  <button
                    aria-pressed={f.following}
                    onClick={() => load("follow", { id: f.id, value: !f.following })}
                  >
                    {f.following ? (
                      <>
                        <Check size={16} /> Following
                      </>
                    ) : (
                      "Follow"
                    )}
                  </button>
                </header>
                {f.sharing && f.sharedByThem && <PickTogether library={library} name={f.name} {...{common, open, selected, region, feedback}}/>}
                {f.following ? (
                  <>
                    <h4>From {f.name}</h4>
                    {incoming.map((p) => (
                      <button className="scene-row-link" key={p.id} onClick={() => view(p)}>
                        {p.name}
                        <ChevronRight size={18} />
                      </button>
                    ))}
                    {!incoming.length && <p>No recommendations yet.</p>}
                  </>
                ) : (
                  <p>Recommendations from {f.name} are paused.</p>
                )}
                <button
                  className="scene-row-link"
                  aria-label={f.sharing ? "Stop comparing" : "Compare watchlists"}
                  aria-pressed={f.sharing}
                  onClick={() => load("compare", { id: f.id, value: !f.sharing })}
                >
                  <UsersRound size={19} />
                  {f.sharing ? "Stop comparing" : "Compare watchlists"}
                </button>
                {!f.sharing ? (
                  <p>Both of you must agree to share matching films and series.</p>
                ) : !f.sharedByThem ? (
                  <p>Waiting for {f.name} to agree.</p>
                ) : (
                  <>
                    <details><summary>{common.length} in common</summary>
                    {common.map((t) => (
                      <button className="scene-row-link" key={t.id} onClick={() => open(t)}>
                        {t.name}
                        <ChevronRight size={18} />
                      </button>
                    ))}</details>
                  </>
                )}
                {f.receiving && choices.length > 0 && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const key = new FormData(e.currentTarget).get("key");
                      void load("recommend", { id: f.id, key });
                    }}
                  >
                    <label>
                      Recommend privately to {f.name}
                      <select name="key" required defaultValue="">
                        <option value="">Choose from your watchlist</option>
                        {choices.map((t) => (
                          <option key={t.id} value={keyOf(t)}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="scene-primary">Send recommendation</button>
                  </form>
                )}
                <details><summary>Manage connection</summary>
                {sent.map((p) => (
                  <button
                    key={p.id}
                    className="scene-row-link"
                    onClick={() => load("withdraw", { id: f.id, pick: p.id })}
                  >
                    Withdraw “{p.name}”
                  </button>
                ))}
                {confirm === f.id ? (
                  <>
                    <p>Remove this connection and all recommendations between you?</p>
                    <button className="scene-row-link" onClick={() => load("remove", { id: f.id })}>
                      Yes, remove
                    </button>
                    <button className="scene-row-link" onClick={() => setConfirm("")}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button className="scene-row-link" onClick={() => setConfirm(f.id)}>
                    Remove friend
                  </button>
                )}
                </details>
              </article>
            );
          })}
          <details open={!data.friends.length || !!data.invite}>
            <summary>
              <UserPlus size={18} /> Add a friend
            </summary>
            <p>
              This code expires in 48 hours. Anyone with it can connect once. Share it privately. Both of you
              will see each other’s display names.
            </p>
            {data.invite ? (
              <>
                <input
                  aria-label="Your invite code"
                  readOnly
                  value={data.invite}
                  onFocus={(e) => e.target.select()}
                />
                <button className="scene-row-link" onClick={() => load("cancel")}>
                  Cancel invitation
                </button>
              </>
            ) : (
              <button className="scene-row-link" onClick={() => load("invite")}>
                Create invitation
              </button>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const el = e.currentTarget;
                const code = String(new FormData(el).get("code")).trim();
                void load("accept", { code });
              }}
            >
              <label>
                Have a code?
                <input name="code" required maxLength={40} placeholder="Paste an invite code" />
              </label>
              <button className="scene-primary">Accept invitation</button>
            </form>
          </details>
          <button className="scene-row-link" onClick={() => load()}>
            Refresh friends
          </button>
        </fieldset>
      )}
    </div>
  );
}
