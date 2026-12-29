import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./daylight.css";
import "./scene.css";
import "./collection.css";
import "./title-card.css";
import "./account-settings.css";
import "./discovery-library.css";
import "./guides-and-plans.css";
import "./search-and-services.css";
import "./watch-night.css";
import "./service-planner.css";
import "./calendar-week.css";
import "./cinema.css";
import "./evening-planner.css";
import "./controls.css";
import "./browse-filters.css";
import "./sign-in.css";
import "./game-guide.css";
import "./scene-state.css";
import "./smart-collections.css";
import "./watchlist-rescue.css";
import "./progress-notes.css";
import "./film-progress.css";
import "./game-progress.css";
import "./entertainment-goals.css";
import "./wrapped-goals.css";
import "./weekly-digest.css";
import "./library-import.css";
import "./library-search.css";
import "./screenshot-search.css";
import AppInstallProvider from "./components/app-install-provider";
import BrowserTheme from "./components/browser-theme";
import AppUpdateProvider from "./components/app-updates";
import { appIcons } from "../lib/app-icons";
import { effectiveTheme } from "../lib/seasonal";
import { defaultTheme } from "../lib/themes";
import PrivacyConsent from "./components/privacy-consent";
import LegalLinks from "./components/legal-links";

export function generateMetadata(): Metadata {
  const icon = appIcons.favicon;
  return {
    title: "Scene — Your entertainment library",
    description:
      "Find films and TV series on your services. Track episodes, games and manga together in one place.",
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: "Scene", statusBarStyle: "default" },
    icons: {
      apple: appIcons.apple,
      icon,
      shortcut: icon,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf9f7",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme={effectiveTheme(defaultTheme)}>
      <body className="antialiased">
        <a className="skip-link" href="#main">Skip to content</a>
        <PrivacyConsent>
        <AppInstallProvider>
          <AppUpdateProvider>
          <BrowserTheme />
          {children}
          </AppUpdateProvider>
        </AppInstallProvider>
        <LegalLinks />
        </PrivacyConsent>
      </body>
    </html>
  );
}
