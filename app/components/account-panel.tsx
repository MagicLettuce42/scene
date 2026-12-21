"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  Copy,
  Users,
  Check,
  LoaderCircle,
  Palette,
  Gamepad2,
  Bell,
  ShieldCheck,
  Download,
  Settings2,
  Star,
  ChartPie,
  MessageSquare,
  LogOut,
  Globe2,
  Database,
  FileUp,
} from "lucide-react";
import { AccountSettingsShell, type AccountGroup } from "./account-settings-section";
import PersonalProfile from "./personal-profile";
import type { HubProps } from "./scene-items";
import ProfilePhotoEditor from "./profile-photo-editor";
import { sceneFetch, signOutScene } from "../../lib/auth/client";
import PasskeySettings from "./passkeys";
import AccountSecurity, { VerifyTwoFactor } from "./two-factor";
import { useAccount } from "./scene-access";
import GamingSettings, { type GamingSettingsProps } from "./gaming-settings";
import HomeSettings from "./home-settings";
import type { HomePreferences } from "../../lib/home-preferences";
import { DigestSwitch } from "./digest-view";
import { ReminderSettings } from "./release-reminders";
import AvailabilityAlerts from "./availability-alerts";
import type { Title } from "../../lib/catalogue";
import InstallScene from "./install-scene";
import { AppUpdateSettings } from "./app-updates";
import LibraryImport from "./library-import";
import AccountDataControls from "./account-data-controls";
import ThemePicker from "./theme-picker";
import { themes, type ThemeId } from "../../lib/themes";
import { effectiveTheme } from "../../lib/seasonal";
type AccessList = {
  members: { user_id: string; display_name: string; active: boolean; role: string }[];
  invites: { token_hash: string; label: string; expires_at: string }[];
};
export default function AccountPanel({
  avatar,
  profileLibrary,
  onAvatarChange,
  onOpen,
  onManageReleases,
  onOpenFollowing,
  pending,
  theme,
  onThemeChange,
  seasonal,
  onSeasonalChange,
  onSetup,
  home,
  onHomeChange,
  syncStatus,
  experienceSettings,
  tasteProfileSettings,
  feedbackSettings,
  initialSection,
  onInitialSectionHandled,
  viewingSettings,
  regionSettings,
  regionStatus,
  followingCount,
  favouritesCount,
  ...gaming
}: GamingSettingsProps & {
  avatar: string | null;
  profileLibrary?: HubProps["library"];
  onAvatarChange: (value: string | null) => void;
  onOpen: (title: Title) => void;
  onManageReleases: () => void;
  onOpenFollowing?: () => void;
  home: HomePreferences;
  onHomeChange: (fields: Partial<HomePreferences>) => void;
  pending: number;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  seasonal: boolean;
  onSeasonalChange: (value: boolean) => void;
  onSetup: () => void;
  syncStatus?: ReactNode;
  experienceSettings?: ReactNode;
  tasteProfileSettings?: ReactNode;
  feedbackSettings?: ReactNode;
  initialSection?: string | null;
  onInitialSectionHandled?: () => void;
  viewingSettings?: ReactNode;
  regionSettings?: ReactNode;
  regionStatus?: string;
  followingCount?: number;
  favouritesCount?: number;
}) {
  const account = useAccount(),
    [email, setEmail] = useState(""),
    [list, setList] = useState<AccessList | null>(null),
    [link, setLink] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [signOutError, setSignOutError] = useState(""),
    [copied, setCopied] = useState(false),
    [confirmRevoke, setConfirmRevoke] = useState("");
  useEffect(() => {
    if (initialSection) onInitialSectionHandled?.();
  }, [initialSection, onInitialSectionHandled]);
  async function action(body: Record<string, string>) {
    const r = await sceneFetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      data = (await r.json()) as AccessList & { url?: string; error?: string };
    if (!r.ok) throw Error(data.error || "This could not be completed.");
    return data;
  }
  async function refresh() {
    try {
      setList(await action({ action: "list" }));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (account.role !== "owner" || !account.security.adminReady) return;
    let current = true;
    void action({ action: "list" }).then(
      data => { if (current) setList(data); },
      error => { if (current) setError((error as Error).message); },
    );
    return () => {
      current = false;
      setList(null);
    };
  }, [account.id, account.role, account.security.adminReady]);
  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setLink("");
    setCopied(false);
    try {
      const d = await action({ action: "invite", email });
      setLink(d.url || "");
      setEmail("");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function revoke(userId: string) {
    setBusy(true);
    setError("");
    try {
      await action({ action: "revoke", userId });
      setConfirmRevoke("");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function cancel(id: string) {
    setBusy(true);
    try {
      await action({ action: "cancel-invite", id });
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    if (pending) return;
    setSignOutError("");
    setBusy(true);
    try {
      await signOutScene();
      location.reload();
    } catch {
      setSignOutError("Sign-out could not finish. Please try again.");
      setBusy(false);
    }
  }
  const groups: AccountGroup[] = [
    {
      title: "Preferences",
      items: [
        regionSettings
          ? {
              id: "settings-region",
              title: "Region & services",
              Icon: Globe2,
              status: regionStatus,
              content: regionSettings,
            }
          : null,
        {
          id: "settings-appearance",
          title: "Appearance & home",
          Icon: Palette,
          status: themes.find((t) => t.id === effectiveTheme(theme, seasonal))?.name,
          content: (
            <>
              <ThemePicker
                value={theme}
                onChange={onThemeChange}
                description="Changes apply across your devices."
              />
              <label className="seasonal-setting">
                <input
                  type="checkbox"
                  checked={seasonal}
                  onChange={(event) => onSeasonalChange(event.target.checked)}
                />
                <span>
                  <strong>Seasonal themes</strong>
                  <small>Switch themes for special events, then return to your usual colours.</small>
                </span>
              </label>
              {viewingSettings}
              <HomeSettings
                embedded
                gamingEnabled={gaming.gamingEnabled}
                value={home}
                onChange={onHomeChange}
              />
              <button className="text-button" onClick={onSetup}>
                Run welcome setup again
              </button>
            </>
          ),
        },
        {
          id: "settings-notifications",
          title: "Notifications",
          Icon: Bell,
          description: "Manage your weekly digest, reminders and streaming alerts.",
          content: (
            <>
              {profileLibrary && <DigestSwitch enabled={profileLibrary.weeklyDigest} toggle={profileLibrary.setWeeklyDigest} />}
              <ReminderSettings />
              <AvailabilityAlerts onOpen={onOpen} />
            </>
          ),
        },
        {
          id: "settings-gaming",
          title: "Gaming",
          Icon: Gamepad2,
          status: gaming.gamingEnabled ? "On" : "Off",
          content: <GamingSettings {...gaming} />,
        },
      ],
    },
    {
      title: "Discovery",
      items: [
        {
          id: "settings-experience",
          title: "Recommendations",
          Icon: Star,
          status: favouritesCount
            ? favouritesCount + (favouritesCount === 1 ? " like" : " likes")
            : undefined,
          content: experienceSettings,
        },
        tasteProfileSettings
          ? {
              id: "settings-taste",
              title: "Your taste profile",
              Icon: ChartPie,
              content: tasteProfileSettings,
            }
          : null,
        onOpenFollowing
          ? {
              id: "settings-following",
              title: "Following",
              Icon: Users,
              status: followingCount ? String(followingCount) : undefined,
              onOpen: onOpenFollowing,
            }
          : null,
      ],
    },
    {
      title: "Privacy & security",
      items: [
        profileLibrary ? {
          id: "settings-import",
          title: "Import library",
          Icon: FileUp,
          content: <LibraryImport key={account.id} userId={account.id} library={profileLibrary} />,
        } : null,
        {
          id: "settings-security",
          title: "Security & sessions",
          Icon: ShieldCheck,
          description: "Manage passkeys, two-factor authentication and signed-in devices.",
          status: account.security.enrolled ? "2FA on" : "2FA off",
          content: (
            <>
              <PasskeySettings userId={account.id} owner={account.role === "owner"} />
              <AccountSecurity
                owner={account.role === "owner"}
                pending={pending}
                onChanged={() => window.dispatchEvent(new Event("scene:session-check"))}
              />
            </>
          ),
        },
        {
          id: "settings-data",
          title: "Your data & account",
          Icon: Database,
          content: <AccountDataControls accountId={account.id} pending={pending} />,
        },
      ],
    },
    {
      title: "Help & support",
      items: [
        { id: "settings-feedback", title: "Feedback", Icon: MessageSquare, content: feedbackSettings },
        {
          id: "settings-install",
          title: "Install & updates",
          Icon: Download,
          content: (
            <>
              <AppUpdateSettings pending={pending} />
              <InstallScene />
            </>
          ),
        },
        account.role === "owner"
          ? {
              id: "settings-owner",
              title: "Owner tools",
              Icon: Settings2,
              content: (
                <>
                  {error && (
                    <p role="alert" className="error-notice">
                      {error}
                    </p>
                  )}
                  <section className="account-security">
                    <h3>Release management</h3>
                    <p>Review feed health, update announcements and fix artwork.</p>
                    <button className="button secondary" onClick={onManageReleases}>
                      Manage releases
                    </button>
                  </section>
                  {!account.security.adminReady && (
                    <VerifyTwoFactor
                      heading="Verify to manage people and invitations"
                      onVerified={() => window.dispatchEvent(new Event("scene:session-check"))}
                    />
                  )}
                  {account.security.adminReady && (
                    <section className="access-manager">
                      <h3>People can sign up themselves</h3>
                      <p className="fine-print">
                        Share Scene’s{" "}
                        <a href="/signup" target="_blank" rel="noopener noreferrer">
                          sign-up page
                        </a>
                        . New members confirm their email and get their own watchlist automatically.
                      </p>
                      <h3>Optional invitation</h3>
                      <p className="fine-print">
                        Create a private link for their email, then share it yourself. It expires after 7
                        days. A new link can also reset their Scene password.
                      </p>
                      <form onSubmit={invite} className="invite-form">
                        <label className="sr-only" htmlFor="invite-email">
                          Email to invite
                        </label>
                        <input
                          id="invite-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          maxLength={254}
                          placeholder="Their email address"
                          required
                        />
                        <button className="button primary" disabled={busy}>
                          {busy ? <LoaderCircle size={16} className="spin" /> : "Create invite"}
                        </button>
                      </form>
                      {link && (
                        <div className="invite-result">
                          <label>
                            Private invitation link
                            <input value={link} readOnly onFocus={(e) => e.target.select()} />
                          </label>
                          <button
                            className="button secondary"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(link);
                                setCopied(true);
                              } catch {
                                setError("Select the invitation link and copy it manually.");
                              }
                            }}
                          >
                            {copied ? <Check size={16} /> : <Copy size={16} />}{" "}
                            {copied ? "Copied" : "Copy link"}
                          </button>
                          <p className="fine-print">
                            Only share this with the person you invited. Creating another invite for this
                            email replaces this link.
                          </p>
                        </div>
                      )}
                      <h3>People with access</h3>
                      <p className="fine-print">Email addresses are hidden in people and invitation lists.</p>
                      {list?.members.map((m) => (
                        <div className="access-row" key={m.user_id}>
                          <div>
                            <strong>{m.display_name}</strong>
                            <small>
                              {m.role === "owner" ? "Owner" : m.active ? "Active" : "Access removed"}
                            </small>
                          </div>
                          {m.role !== "owner" &&
                            m.active &&
                            (confirmRevoke === m.user_id ? (
                              <div>
                                <button disabled={busy} onClick={() => revoke(m.user_id)}>
                                  Remove access
                                </button>
                                <button onClick={() => setConfirmRevoke("")}>Keep access</button>
                              </div>
                            ) : (
                              <button disabled={busy} onClick={() => setConfirmRevoke(m.user_id)}>
                                Remove
                              </button>
                            ))}
                        </div>
                      ))}
                      {Boolean(list?.invites.length) && (
                        <>
                          <h3>Pending invitations</h3>
                          {list!.invites.map((i) => (
                            <div className="access-row" key={i.token_hash}>
                              <span>
                                {i.label || "Pending invitation"}
                                <small>Expires {new Date(i.expires_at).toLocaleDateString("en-GB")}</small>
                              </span>
                              <button disabled={busy} onClick={() => cancel(i.token_hash)}>
                                Cancel
                              </button>
                            </div>
                          ))}
                        </>
                      )}
                      {!list && (
                        <button className="text-button" onClick={refresh}>
                          Load people
                        </button>
                      )}
                    </section>
                  )}
                </>
              ),
            }
          : null,
      ],
    },
  ];
  return (
    <AccountSettingsShell
      initialSection={initialSection}
      groups={groups}
      syncStatus={syncStatus}
      identity={{ name: account.name, role: account.role, photo: avatar }}
      profile={
        <>
          {profileLibrary && <PersonalProfile library={profileLibrary} name={account.name} onOpen={onOpen} />}
          <p className="account-email">{account.email}</p>
          <ProfilePhotoEditor
            photo={avatar}
            name={account.name}
            userId={account.id}
            onChange={onAvatarChange}
          />
        </>
      }
      footer={
        <div className="account-signout">
          {signOutError && (
            <p role="alert" className="error-notice">
              {signOutError}
            </p>
          )}
          {pending > 0 && <p className="fine-print">Your changes need to sync before you can sign out.</p>}
          <button className="account-menu-row" disabled={busy || pending > 0} onClick={signOut}>
            <LogOut size={19} aria-hidden="true" />
            Sign out
          </button>
        </div>
      }
    />
  );
}
