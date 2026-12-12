"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowLeft, ChevronRight, type LucideIcon } from "lucide-react";
import SceneWordmark from "./scene-wordmark";

type Item = {
  id: string;
  title: string;
  Icon: LucideIcon;
  status?: string;
  description?: string;
} & ({ content: ReactNode; onOpen?: never } | { onOpen: () => void; content?: never });

export type AccountGroup = { title: string; items: (Item | null)[] };

const wideQuery = "(min-width: 900px)";
function subscribe(notify: () => void) {
  const query = window.matchMedia(wideQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}
const isWide = () => window.matchMedia(wideQuery).matches;

export function AccountSettingsShell({
  identity,
  profile,
  syncStatus,
  groups,
  footer,
  initialSection,
}: {
  identity: ReactNode;
  profile: ReactNode;
  syncStatus?: ReactNode;
  groups: AccountGroup[];
  footer: ReactNode;
  initialSection?: string | null;
}) {
  const wide = useSyncExternalStore(subscribe, isWide, () => false);
  const [selection, setSelection] = useState(initialSection ?? null);
  const menu = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const detail = useRef<HTMLElement>(null);
  const returnTo = useRef<string | null>(null);
  const items = groups.flatMap((group) => group.items).filter((item): item is Item => !!item && !item.onOpen);
  const active =
    selection === "settings-profile"
      ? { id: selection, title: "Your profile", description: "", content: profile }
      : (items.find((item) => item.id === selection) ?? (wide ? items[0] : undefined));
  const activeId = active?.id;
  const showMenu = wide || !active;

  function select(id: string, keyboard: boolean) {
    setSelection(id);
    if (keyboard && wide) {
      // Move past the remaining menu links so Tab reaches the selected controls.
      requestAnimationFrame(() => detail.current?.focus({ preventScroll: true }));
    }
  }

  useEffect(() => {
    if (!activeId && returnTo.current) {
      const link = document.getElementById(returnTo.current + "-link");
      link?.focus({ preventScroll: true });
      link?.scrollIntoView({ block: "nearest", behavior: "instant" });
      returnTo.current = null;
      return;
    }
    detail.current?.scrollTo({ top: 0, behavior: "instant" });
    if (activeId && wide) {
      const link = document.getElementById(activeId + "-link");
      link?.scrollIntoView({ block: "nearest", behavior: "instant" });
      if (!menu.current?.contains(document.activeElement)) heading.current?.focus({ preventScroll: true });
    } else {
      heading.current?.focus({ preventScroll: true });
    }
  }, [activeId, wide]);

  return (
    <div className="account-settings account-menu" data-wide={wide}>
      <div className="account-top">
        {!showMenu && (
          <button
            className="account-back"
            onClick={() => {
              returnTo.current = active.id;
              setSelection(null);
            }}
            aria-label="Account"
          >
            <ArrowLeft size={21} />
          </button>
        )}
        <h2 id="dialog-title" tabIndex={-1} ref={heading}>
          {showMenu ? "Account" : active.title}
        </h2>
        {wide && active && (
          <h3 id="account-section-title" aria-live="polite">
            {active.title}
          </h3>
        )}
      </div>
      <div className="account-layout">
        <nav className="account-index" ref={menu} aria-label="Account settings" hidden={!showMenu}>
          <div className="account-pass">
            <button
              id="settings-profile-link"
              className="account-profile-link"
              aria-current={active?.id === "settings-profile" ? "page" : undefined}
              onClick={(event) => select("settings-profile", event.detail === 0)}
            >
              {identity}
              <span className="account-edit-label">
                Edit profile <ChevronRight size={15} />
              </span>
              <SceneWordmark decorative />
            </button>
            {syncStatus}
          </div>
          {groups.map((group) => (
            <section key={group.title} className="account-group">
              <h3 className="account-menu-group">{group.title}</h3>
              <div className="account-rows">
                {group.items.map(
                  (item) =>
                    item && (
                      <button
                        className="account-menu-row"
                        id={item.id + "-link"}
                        key={item.id}
                        aria-current={active?.id === item.id ? "page" : undefined}
                        onClick={item.onOpen ?? ((event) => select(item.id, event.detail === 0))}
                      >
                        <item.Icon size={20} aria-hidden="true" />
                        <span className="account-row-label">{item.title}</span>
                        {item.status && <span className="account-value">{item.status}</span>}
                        <ChevronRight className="account-arrow" size={17} aria-hidden="true" />
                      </button>
                    ),
                )}
              </div>
            </section>
          ))}
          {footer}
        </nav>
        {active && (
          <section
            className="account-detail"
            ref={detail}
            tabIndex={-1}
            key={active.id}
            id={active.id}
            aria-labelledby={wide ? "account-section-title" : "dialog-title"}
          >
            {active.description && <p className="account-detail-intro">{active.description}</p>}
            <div className="account-settings-body">{active.content}</div>
          </section>
        )}
      </div>
    </div>
  );
}
