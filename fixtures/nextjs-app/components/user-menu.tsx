"use client";
import { useUser } from "./providers";

export function UserMenu() {
  const user = useUser();
  return <button>{user.name}</button>;
}
