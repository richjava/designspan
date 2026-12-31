"use client";
import { useState } from "react";
import { useUser } from "./providers";

export function SettingsForm() {
  const user = useUser();
  const [name, setName] = useState(user.name);
  return (
    <form className="card">
      <label className="label">Name</label>
      <input value={name} onChange={(e) => setName(e.target.value)} />
    </form>
  );
}
