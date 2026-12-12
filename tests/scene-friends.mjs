// Run in an isolated Postgres instance with @electric-sql/pglite available.
// An optional argument points at a separate Node project with the test dependency.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = createRequire(path.resolve(process.argv[2] || ".", "package.json"))(
  "@electric-sql/pglite",
);
(async () => {
  const db = await PGlite.create(),
    id = (n) => "11111111-1111-4111-8111-11111111111" + n;
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema scene_private;grant usage on schema scene_private to authenticated;
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 create function scene_private.session_allowed() returns boolean language sql as $$select current_setting('test.sec')='ok'$$;
 create table scene_members(user_id uuid primary key,display_name text,active boolean);
 create table scene_libraries(user_id uuid primary key,payload jsonb);
 set test.sec='ok';`);
  for (const n of [1, 2, 3]) {
    const entries = {
      a: { saved: true, title: { kind: "movie", tmdbId: 42, name: "Common" }, note: "PRIVATE" },
      b: { saved: true, title: { kind: "series", tmdbId: 2 + n, name: "Only " + n } },
      c: { saved: false, title: { kind: "movie", tmdbId: 1, name: "No" } },
    };
    await db.exec(
      `insert into scene_members values ('${id(n)}','${n == 2 ? "private@email" : "Friend" + n}',true);insert into scene_libraries values ('${id(n)}','${JSON.stringify({ entries })}');`,
    );
  }
  await db.exec(fs.readFileSync("supabase/migrations/20261212203933_scene_friendships.sql", "utf8"));
  async function act(n, a = "list", opts = {}) {
    await db.exec(`set role authenticated; set test.uid='${id(n)}';`);
    return (await db.query("select public.scene_friends($1,$2) as val", [a, JSON.stringify(opts)])).rows[0]
      .val;
  }
  const original = (await act(1, "invite")).invite;
  await act(1, "cancel");
  await assert.rejects(act(2, "accept", { code: original }));
  const expired = (await act(1, "invite")).invite;
  await db.exec("reset role; update scene_private.friendships set expires=now()-interval '1 hour'");
  await assert.rejects(act(2, "accept", { code: expired }));
  const code = (await act(1, "invite")).invite;
  await assert.rejects(act(1, "accept", { code }));
  await db.exec("reset role; update scene_members set active=false where display_name='Friend3'");
  await assert.rejects(act(3, "accept", { code }));
  await db.exec("reset role; update scene_members set active=true");
  const b = await act(2, "accept", { code });
  const args = { id: b.friends[0].id };
  await assert.rejects(act(3, "accept", { code }));
  await assert.rejects(act(3, "compare", { ...args, value: true }));
  const a = await act(1, "compare", { ...args, value: true });
  assert.deepEqual(a.friends[0].common, []);
  assert.equal(a.friends[0].name, "Scene member");
  const both = await act(2, "compare", { ...args, value: true });
  assert.deepEqual(both.friends[0].common, ["movie:42"]);
  assert(!JSON.stringify(both).includes("PRIVATE"));
  await assert.rejects(act(1, "recommend", { ...args, key: "movie:1" }));
  const rec = await act(1, "recommend", { ...args, key: "series:3" });
  assert.equal((await act(2)).picks.length, 1);
  assert.equal((await act(3)).picks.length, 0);
  assert.equal((await act(2, "follow", { ...args, value: false })).picks.length, 0);
  await assert.rejects(act(1, "recommend", { ...args, key: "movie:42" }));
  await act(1, "withdraw", { ...args, pick: rec.picks[0].id });
  assert.equal((await act(2, "follow", { ...args, value: true })).picks.length, 0);
  await act(2, "compare", { ...args, value: false });
  assert.deepEqual((await act(1)).friends[0].common, []);
  await act(2, "remove", args);
  assert.equal((await act(1)).friends.length, 0);
  await assert.rejects(db.query("select * from scene_private.friendships"));
  await db.exec("set test.sec='invalid'");
  await assert.rejects(act(1));
  await db.exec("set role anon");
  await assert.rejects(db.query("select public.scene_friends('list','{}')"));
  console.log(
    "PASS isolated Postgres: single-use non-self invitation, participant checks, mutual comparison, hidden notes and email, saved-only recommendation, mute, withdraw, unshare, remove, signed-out and direct access denied",
  );
  await db.close();
})().catch((e) => {
  console.error(String(e).slice(0, 450), e.where);
  process.exit(1);
});
