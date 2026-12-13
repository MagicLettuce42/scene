"use client";
import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
// Worker SSR must not start GSAP's ticker during module initialization.
if (typeof window !== "undefined") gsap.registerPlugin(useGSAP);

/** Scoped, optional decoration: never gates content, state or network requests. */
export default function SceneMotion({ entrance = false }: { entrance?: boolean }) {
  const marker = useRef<HTMLSpanElement>(null);
  useGSAP((_context, contextSafe) => {
    const root = marker.current?.parentElement;
    if (!root || !contextSafe) return;
    const media = gsap.matchMedia();
    let remove = () => {};
    const frames = new Set<number>();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const badges = new Set<HTMLElement>();
    const mediaMotion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    media.add(mediaMotion.media, () => {
      if (entrance && root.classList.contains("screening-login")) {
        gsap.from(root.querySelectorAll(".account-brand, .account-card > h1, .account-intro, .account-form"), {
          y: 24, opacity: 0, duration: .85, stagger: .16, ease: "power2.out", clearProps: "transform,opacity",
        });
      }
      const respond = contextSafe((event: MouseEvent) => {
        const button = (event.target as Element)?.closest<HTMLButtonElement>(".save-button, .feedback-actions button, .detail-actions button[aria-pressed], .film-actions button");
        if (!button || button.disabled || !root.contains(button)) return;
        const save = button.classList.contains("save-button");
        if (save) button.parentElement?.querySelector(".scene-save-confirmation")?.remove();
        // React can replace the icon when toggling Saved. Wait for the new
        // SVG and leave both its label and the tap target stationary.
        const frame = requestAnimationFrame(contextSafe(() => {
          frames.delete(frame);
          if (!button.isConnected || !mediaMotion.matches) return;
          const icon = button.querySelector("svg");
          if (icon) {
            gsap.killTweensOf(icon);
            gsap.fromTo(icon, { scale: .78 }, {
              scale: 1, duration: .28, ease: "back.out(2)", clearProps: "transform",
            });
          }
          if (!save || button.getAttribute("aria-pressed") !== "true") return;
          const host = button.closest<HTMLElement>(".poster-wrap, .featured-pick");
          if (!host) return;
          host.querySelector(".scene-save-confirmation")?.remove();
          const badge = document.createElement("span");
          badge.className = "scene-save-confirmation";
          badge.textContent = "✓ Saved to watchlist";
          badge.setAttribute("aria-hidden", "true");
          host.appendChild(badge);
          badges.add(badge);
          gsap.from(badge, { y: 10, opacity: 0, duration: .38, clearProps: "transform,opacity" });
          const timer = setTimeout(() => { badge.remove(); badges.delete(badge); timers.delete(timer); }, 1800);
          timers.add(timer);
        }));
        frames.add(frame);
      });
      root.addEventListener("click", respond, true);
      remove = () => root.removeEventListener("click", respond, true);
      return () => remove();
    });
    return () => { remove(); frames.forEach(cancelAnimationFrame); timers.forEach(clearTimeout); badges.forEach(b => b.remove()); media.revert(); };
  }, { scope: marker, dependencies: [entrance] });
  return <span ref={marker} hidden aria-hidden="true" />;
}
