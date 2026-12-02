"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";

export function PasswordField({ label, autoComplete, required, minLength, maxLength }: {
  label: string;
  autoComplete: "current-password" | "new-password";
  required?: boolean;
  minLength?: number;
  maxLength: number;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return <div className="form-field">
    <label htmlFor={id}>{label}</label>
    <div className="password-input">
      <input id={id} name="password" type={visible ? "text" : "password"} autoComplete={autoComplete}
        required={required} minLength={minLength} maxLength={maxLength} spellCheck={false} autoCapitalize="none" />
      <button type="button" className="password-toggle" aria-controls={id}
        aria-label={visible ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
        title={visible ? "Sembunyikan kata sandi" : "Lihat kata sandi"} onClick={() => setVisible((value) => !value)}>
        <Icon size={18} aria-hidden="true" />
      </button>
    </div>
  </div>;
}
