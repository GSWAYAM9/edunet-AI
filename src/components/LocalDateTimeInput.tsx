"use client";
import { useState } from "react";

/** datetime-local input that submits a full ISO timestamp (with the viewer's timezone) as `name`. */
export function LocalDateTimeInput({ name, required }: { name: string; required?: boolean }) {
  const [iso, setIso] = useState("");
  return (
    <>
      <input type="datetime-local" required={required} className="input"
        onChange={(e) => setIso(e.target.value ? new Date(e.target.value).toISOString() : "")} />
      <input type="hidden" name={name} value={iso} />
    </>
  );
}
