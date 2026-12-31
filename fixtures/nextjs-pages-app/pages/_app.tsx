import type { AppProps } from "next/app";
import { Sidebar } from "@/components/sidebar";
import "@/styles/globals.css";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <div className="shell">
      <Sidebar />
      <main className="main">
        <Component {...pageProps} />
      </main>
    </div>
  );
}
