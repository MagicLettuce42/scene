"use client";
import { useAvailabilityClock } from "./use-availability-clock";
import SmartCollection from "./smart-collection";
import { matchReason } from "../../lib/smart-collections";
import { SceneState } from "./scene-state";
import { useState } from "react";
import { ArrowLeft, Check, ChevronRight, Folder, Plus, Pencil, LockKeyhole, Sparkles } from "lucide-react";
import { type ShelfItem } from "../../lib/scene-shelf";
import { Cover, ItemRow, type HubProps } from "./scene-items";

const memberKey = (item: ShelfItem) => item.key.replace(/^screen:/, "");
const formatLabel = { movie: "Film", series: "TV", game: "Game", manga: "Manga" };
function Stack({ items }: { items: ShelfItem[] }) {
  const illustrated = items.filter(item => {
    if (item.format === "game") return item.game.image;
    if (item.format === "manga") return item.manga.poster;
    return item.title.poster;
  });
  return (
    <span className="collection-art" aria-hidden="true">
      {(illustrated.length ? illustrated : items)
        .slice(0, 3)
        .reverse()
        .map((item) => (
          <span className="scene-thumbnail" key={item.key}>
            <Cover item={item} priority />
          </span>
        ))}
      {!items.length && <Folder />}
    </span>
  );
}

export default function LibraryCollections({
  items,
  library,
  show,
  view,
  search,
}: Pick<HubProps, "library" | "search"> & {
  items: ShelfItem[];
  show: (item: ShelfItem) => void;
  view: (item: ShelfItem) => void;
}) {
  const [smart, setSmart] = useState(false);
  const [id, setId] = useState("");
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const now = useAvailabilityClock();
  const { collections } = library;
  const current = collections.find((c) => c.id === id);
  const members = (collection: (typeof collections)[number]) =>
    items.filter(item => collection.rules
      ? matchReason(item, collection.rules, library.selected, now, library.region) !== null
      : collection.members[memberKey(item)] === true);
  const visible = current && !current.rules ? members(current) : [];
  const full = current && Object.values(current.members).filter(Boolean).length >= 500;
  function open(next: string, edit = false) {
    setSmart(false);
    setId(next);
    setEditing(edit);
    setCreating(false);
    setConfirm(false);
    setName("");
    setQuery("");
  }
  function create() {
    if (name.trim() && collections.length < 20) {
      open(library.createCollection(name.trim()), true);
      setName(name.trim());
    }
  }
  if (smart || current?.rules) {
    return <SmartCollection key={current?.id || "new"} collection={current} {...{ items, library, open, show, view, now }} />;
  }
  const matches = items.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <section className="my-collections">
      {!current ? (
        <>
          <div className="scene-heading">
            <h2>My collections</h2>
            {(creating || collections.length > 0) && <button disabled={collections.length >= 20} onClick={() => setCreating(!creating)}>
              <Plus size={17} />
              New collection
            </button>}
          </div>
          <p>
            <LockKeyhole size={14} />
            Private to you
          </p>
          {!creating && collections.length < 20 && (
            <button className="smart-start" aria-label="Smart collection" onClick={() => setSmart(true)}>
              <Sparkles size={23} />
              <span><strong>Smart collection</strong><small>Pick rules and titles update automatically.</small></span>
              <Plus size={20} />
            </button>
          )}
          {creating && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                create();
              }}
            >
              <label>
                Collection name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={50}
                  placeholder="Weekend favourites"
                />
              </label>
              <button className="scene-primary" disabled={!name.trim()}>
                Create collection
              </button>
            </form>
          )}
          {collections.length === 20 && <p>You can have up to 20 collections.</p>}
          {!collections.length && !creating && (
            <SceneState kind="collections" title="Bring your favourites together"
              action="New collection" onAction={() => setCreating(true)}>
              Mix films, TV, {library.gamingEnabled ? "games and " : "and "}manga from your library.
            </SceneState>
          )}
          <div className="collection-tiles">
            {collections.map((c) => {
              const list = members(c);
              return (
                <button key={c.id} onClick={() => open(c.id)}>
                  <Stack items={list} />
                  <span>
                    {c.rules && <span className="smart-label"><Sparkles size={14} />Smart</span>}
                    <strong>{c.name}</strong>
                    <small>
                      {list.length} {list.length === 1 ? "title" : "titles"}
                    </small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <button className="world-back" onClick={() => open("")}>
            <ArrowLeft size={16} />
            All collections
          </button>
          <div className="scene-heading">
            <h2>{current.name}</h2>
            <button
              onClick={() => {
                setEditing(!editing);
                setName(current.name);
                setConfirm(false);
                setQuery("");
              }}
            >
              {editing ? (
                <>
                  <Check size={16} />
                  Done
                </>
              ) : (
                <>
                  <Pencil size={16} />
                  Edit
                </>
              )}
            </button>
          </div>
          {editing ? (
            <>
              <details>
                <summary>Collection settings</summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim()) library.renameCollection(id, name.trim());
                  }}
                >
                  <label>
                    Collection name
                    <input required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
                  </label>
                  <button className="scene-primary" disabled={!name.trim() || name.trim() === current.name}>
                    Rename
                  </button>
                </form>
                {confirm ? (
                  <>
                    <p>Delete this collection? Your titles will stay in your library.</p>
                    <button
                      className="text-button"
                      onClick={() => {
                        if (library.deleteCollection(id)) open("");
                      }}
                    >
                      Confirm deletion
                    </button>
                    <button className="text-button" onClick={() => setConfirm(false)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button className="text-button" onClick={() => setConfirm(true)}>
                    Delete collection
                  </button>
                )}
              </details>
              <label>
                Choose from your library · {visible.length} selected
                <input
                  type="search"
                  placeholder="Search your library"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              {full && <p>A collection can contain up to 500 titles.</p>}
              <div className="library-group">
                {matches.map((item) => {
                  const checked = current.members[memberKey(item)] === true;
                  return (
                    <button
                      key={item.key}
                      className="scene-row"
                      aria-pressed={checked}
                      disabled={!checked && full}
                      onClick={() => library.collectionMember(id, memberKey(item), !checked)}
                    >
                      <span className="scene-thumbnail">
                        <Cover item={item} />
                      </span>
                      <span>
                        <strong>{item.name}</strong>
                        <small>
                          {formatLabel[item.format]} · {item.group}
                        </small>
                      </span>
                      {checked ? <Check size={20} /> : <Plus size={20} />}
                    </button>
                  );
                })}
              </div>
              {!matches.length && (
                <p>{items.length ? "No matching titles." : "Save a title to your library first."}</p>
              )}
              {!items.length && (
                <button className="text-button" onClick={search}>
                  Browse titles
                </button>
              )}
            </>
          ) : visible.length ? (
            <div className="library-group">
              {visible.map((item) => (
                <ItemRow
                  key={item.key}
                  item={item}
                  click={() => show(item)}
                  sub={formatLabel[item.format] + " · " + item.group}
                />
              ))}
            </div>
          ) : (
            <button
              className="scene-primary"
              onClick={() => {
                setEditing(true);
                setName(current.name);
              }}
            >
              Add titles
            </button>
          )}
        </>
      )}
    </section>
  );
}
