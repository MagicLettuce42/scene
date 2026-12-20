"use client";
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import {
  Home,
  Search,
  Bookmark,
  CalendarDays,
  Settings,
  Bell,
  Film,
  Tv,
  Gamepad2,
  BookOpen,
  CalendarRange,
  ListVideo,
} from "lucide-react";
import type { View } from "../../lib/tab-memory";
import SceneHomeButton from "./scene-home-button";
import ProfileAvatar from "./profile-avatar";
import AccountPass, { type AccountIdentity } from "./account-pass";

export type Surface = "search" | "library" | "calendar" | null;
export type SceneNavigationProps = {
  contentRef: RefObject<HTMLElement | null>;
  view: View;
  surface: Surface;
  submitted: boolean;
  gamingEnabled: boolean;
  ready: boolean;
  unreadCount?: number;
  onUpdates?: () => void;
  savedCount: number;
  identity: AccountIdentity;
  syncStatus: ReactNode;
  onNavigate: (view: View) => void;
  onSurface: (surface: Surface) => void;
  onAccount: () => void;
  onProfile: () => void;
};
const destinations = [
  { id: "films", label: "Films", Icon: Film },
  { id: "series", label: "TV series", Icon: Tv },
  { id: "gaming", label: "Gaming", Icon: Gamepad2 },
  { id: "manga", label: "Manga", Icon: BookOpen },
  { id: "upcoming", label: "Upcoming", Icon: CalendarRange },
  { id: "watchlist", label: "Watchlist", Icon: ListVideo },
] as const;

const tabs = [
  { id: null, label: "Home", Icon: Home },
  { id: "search", label: "Search", Icon: Search },
  { id: "library", label: "Library", Icon: Bookmark },
  { id: "calendar", label: "Calendar", Icon: CalendarDays },
] as const;

export function BrowseLinks(props: Pick<SceneNavigationProps, "gamingEnabled" | "view" | "onNavigate"> & {
  group?: "formats" | "shortcuts";
}) {
  return (
    <div className="scene-browse">
      {destinations
        .filter((t) => t.id !== "gaming" || props.gamingEnabled)
        .filter((t) => !props.group || (t.id === "upcoming" || t.id === "watchlist") === (props.group === "shortcuts"))
        .map((t) => (
          <button
            key={t.id}
            className={props.view === t.id ? "active" : ""}
            onClick={() => props.onNavigate(t.id)}
          >
            <t.Icon size={21} />
            <span>{props.group && t.id === "gaming" ? "Games" : t.label}</span>
          </button>
        ))}
    </div>
  );
}

function MobileTabTrack({ index, contentRef, ready }: Pick<SceneNavigationProps, "contentRef" | "ready"> & { index: number }) {
  const previous = useRef(index);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = index;
    const page = contentRef.current;
    if (!ready || from === index || !page?.animate) return;
    const motion = window.matchMedia("(max-width: 800px) and (prefers-reduced-motion: no-preference)");
    if (!motion.matches) return;

    // Keep the same DOM, focus and scroll handling. A second tap interrupts
    // only this entrance and never has to wait for a transition to finish.
    const arrival = page.animate(
      [{ opacity: 0.56, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }],
      { duration: 240, easing: "cubic-bezier(.2,.8,.25,1)" },
    );
    const stop = () => arrival.cancel();
    motion.addEventListener("change", stop);
    return () => {
      motion.removeEventListener("change", stop);
      stop();
    };
  }, [index, contentRef, ready]);
  return (
    <span
      className="scene-nav-track"
      aria-hidden="true"
      style={{ transform: `translateX(${((index + 0.5) / tabs.length - 0.5) * 100}%)` }}
    />
  );
}

export default function SceneNavigation(props: SceneNavigationProps) {
  const active = props.submitted
    ? "search"
    : (props.surface ??
      (props.view === "discover"
        ? null
        : props.view === "watchlist"
          ? "library"
          : props.view === "upcoming"
            ? "calendar"
            : "search"));
  const index = tabs.findIndex(tab => tab.id === active);
  const links = tabs.map(({ id, label, Icon }) => (
    <button
      key={label}
      className={active === id ? "active" : ""}
      aria-current={active === id ? "page" : undefined}
      onClick={() => props.onSurface(id)}
    >
      <Icon
        size={23}
        fill={active === id && id !== "calendar" && id !== "search" ? "currentColor" : "none"}
      />
      <span>{label}</span>
    </button>
  ));
  return (
    <>
      <header className="site-header daylight-header">
        <div className="header-inner">
          <SceneHomeButton onHome={() => props.onSurface(null)} />
          <nav className="desktop-nav" aria-label="Main navigation">
            {links}
            <BrowseLinks {...props} />
          </nav>
          <div className="header-actions">
            {props.onUpdates && (
              <button
                className="daylight-updates-button"
                disabled={!props.ready}
                onClick={props.onUpdates}
                aria-label={`Your updates${props.unreadCount ? `, ${props.unreadCount} new` : ""}`}
              >
                <Bell size={25} />
                <span>Updates</span>
                {Boolean(props.unreadCount) && <b>{props.unreadCount! > 99 ? "99+" : props.unreadCount}</b>}
              </button>
            )}
            <button
              className="daylight-settings"
              disabled={!props.ready}
              onClick={props.onAccount}
              title="Account & settings"
              aria-label="Your Scene account and settings"
            >
              <ProfileAvatar photo={props.identity.photo} name={props.identity.name} />
              <Settings size={19} aria-hidden="true" />
            </button>
            <AccountPass
              identity={props.identity}
              disabled={!props.ready}
              onProfile={props.onProfile}
              syncStatus={props.syncStatus}
            />
          </div>
        </div>
      </header>
      <nav className="mobile-nav daylight-mobile-nav" aria-label="Mobile navigation">
        <MobileTabTrack index={index} contentRef={props.contentRef} ready={props.ready} />
        {links}
      </nav>
    </>
  );
}
