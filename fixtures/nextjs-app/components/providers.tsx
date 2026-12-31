"use client";
import { createContext, useContext, useState, type ReactNode } from "react";

type User = { name: string };
const UserContext = createContext<User | null>(null);

export function useUser() {
  const user = useContext(UserContext);
  if (!user) throw new Error("useUser must be used inside Providers");
  return user;
}

export function Providers({ children }: { children: ReactNode }) {
  const [user] = useState<User>({ name: "Jordan" });
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}
