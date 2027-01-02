import "@fontsource-variable/inter";
import "./styles.css";
import { Preferences } from "@ui-sdk/react/preferences";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { colorScheme } from "./design-system";
import { Gallery } from "./design-system/gallery/Gallery";

const gallery = import.meta.env.DEV && location.pathname === "/gallery";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Preferences preferences={[colorScheme]} className="h-full overflow-hidden">
      {gallery ? <Gallery /> : <App />}
    </Preferences>
  </StrictMode>,
);
