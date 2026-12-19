"use client";

import { useId, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import SceneWordmark from "./scene-wordmark";

if (typeof window !== "undefined") gsap.registerPlugin(useGSAP);

export default function SceneHomeButton({ onHome }: { onHome: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const shine = useId();

  useGSAP(() => {
    const home = button.current;
    const logo = home?.querySelector(".scene-home-logo");
    const image = home?.querySelector("img");
    const light = home?.querySelector("linearGradient");
    if (!home || !logo || !image || !light) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      // Keep the button and its focus ring stationary while the artwork turns.
      const turn = gsap.timeline({ paused: true })
        .set(logo, { transformPerspective: 340 })
        .to(logo, { rotationY: 49, rotationX: 9, rotationZ: -5, scale: 1.08, duration: .32, ease: "power2.inOut" })
        .to(logo, {
          rotationY: 0, rotationX: 0, rotationZ: 0, scale: 1, duration: .78,
          ease: "back.out(1.15)", clearProps: "transform",
        })
        .to(image, {
          filter: "drop-shadow(-1px 1px 0 #a2ffff) drop-shadow(-2px 1px 0 #087987) drop-shadow(-2px 1px 0 #073748)",
          duration: .32, ease: "power2.inOut", repeat: 1, yoyo: true, yoyoEase: "power2.out",
          clearProps: "filter",
        }, 0)
        .to(light, { attr: { gradientTransform: "translate(1400 0)" }, duration: .9, ease: "power1.inOut" }, .3);

      const play = () => { turn.restart(); };
      if (image.complete) play();
      else image.addEventListener("load", play, { once: true });
      home.addEventListener("click", play);
      return () => {
        image.removeEventListener("load", play);
        home.removeEventListener("click", play);
      };
    });
    return () => media.revert();
  }, { scope: button });

  return (
    <button ref={button} type="button" className="brand" onClick={onHome} aria-label="Scene home">
      <span className="scene-home-logo" aria-hidden="true">
        <SceneWordmark decorative />
        <svg viewBox="12 516 1232 238" focusable="false">
          <defs>
            <linearGradient id={shine} gradientUnits="userSpaceOnUse" x1="0" y1="536" x2="430" y2="725"
              gradientTransform="translate(-640 0)">
              <stop stopColor="#00f4ff" stopOpacity="0" />
              <stop offset=".32" stopColor="#00f4ff" stopOpacity=".94" />
              <stop offset=".46" stopColor="#fff" />
              <stop offset=".62" stopColor="#ffffec" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <use href="/branding/scene-acid.svg#letters" fill={`url(#${shine})`} />
        </svg>
      </span>
    </button>
  );
}
