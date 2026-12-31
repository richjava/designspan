import { createColorScheme, createLocalStorage } from "@ui-sdk/core";

export const colorScheme = createColorScheme({ storage: createLocalStorage("cockpit-color-scheme"), global: true });
