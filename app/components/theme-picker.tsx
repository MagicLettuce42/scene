"use client";
import { useId } from "react";
import { Check } from "lucide-react";
import { themes, type ThemeId } from "../../lib/themes";
import ThemeArt from "./theme-art";

export default function ThemePicker({
  value,
  onChange,
  description,
}: {
  value: ThemeId;
  onChange: (theme: ThemeId) => void;
  description?: string;
}) {
  const id = useId();
  return (
    <fieldset className="theme-picker" aria-describedby={`${id}-help`}>
      <legend>Your theme</legend>
      <p className="fine-print" id={`${id}-help`}>
        {description || "Your theme follows you across devices."}
      </p>
      <div className="theme-options">
        {themes.map((theme) => (
          <label key={theme.id} className={`theme-option ${value === theme.id ? "selected" : ""}`}>
            <input
              type="radio"
              name={`${id}-theme`}
              value={theme.id}
              checked={value === theme.id}
              onChange={() => onChange(theme.id)}
            />
            <span className="theme-sample" data-theme={theme.id}>
              <ThemeArt id={theme.id} />
              <strong>{theme.name}</strong>
              <span className="sr-only">{theme.description}</span>
              {value === theme.id && <span className="theme-check" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
