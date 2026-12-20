"use client";

import { useState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";

type Field = { label: string; value: string; onChange: (value: string) => void };

export function EntryEmail({ label, value, onChange }: Field) {
  return (
    <label>
      {label}
      <span className="entry-field">
        <Mail size={20} aria-hidden="true" />
        <input type="email" autoComplete="username" placeholder="you@example.com"
          value={value} maxLength={254} required onChange={event => onChange(event.target.value)} />
      </span>
    </label>
  );
}

export function EntryPassword({ label, value, onChange, current = false, confirm = false }: Field & {
  current?: boolean;
  confirm?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const id = confirm ? "scene-confirm-password" : "scene-password";
  return (
    <div className="entry-password">
      <div className="entry-password-label">
        <label htmlFor={id}>{label}</label>
        {current && <a href="/reset-password">Forgot password?</a>}
      </div>
      <span className="password-field">
        <LockKeyhole size={20} aria-hidden="true" />
        <input
          id={id} type={visible ? "text" : "password"}
          placeholder={current ? "Enter your password" : confirm ? "Repeat your password" : "At least 12 characters"}
          autoComplete={current ? "current-password" : "new-password"}
          value={value} minLength={current ? 1 : 12} maxLength={128} required
          onChange={event => onChange(event.target.value)}
        />
        <button type="button" className="password-toggle" aria-controls={id}
          aria-label={`${visible ? "Hide" : "Show"} ${confirm ? "password confirmation" : "password"}`}
          aria-pressed={visible} onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </div>
  );
}
