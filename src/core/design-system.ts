import fs from "node:fs";
import path from "node:path";
import { isDesignSystemFile } from "./variations/service";

const SKIP = new Set(["node_modules", ".git", ".next", "dist", "coverage", ".cockpit", ".scratch"]);
const STYLE_FILE = /\.(css|scss|sass|less)$/;
const MODULE_STYLE = /\.module\.(css|scss|sass|less)$/;
const TOKEN_FILE = /(^|\/)(globals?|theme|tokens|variables)\.(css|scss|sass|less|ts|js|mjs|cjs)$/;
const CONFIG_FILE = /(^|\/)(tailwind\.config\.[cm]?[jt]s|postcss\.config\.[cm]?[jt]s|components\.json)$/;
const COMPONENT_DIR = /(^|\/)((src\/)?components\/ui|(src\/)?design-system)(\/|$)/;
const FILE_LIMIT = 40;
const READ_LIMIT = 32_000;

const STYLING_PACKAGES: [string, string][] = [
  ["tailwindcss", "tailwind"],
  ["sass", "sass"],
  ["less", "less"],
  ["styled-components", "styled-components"],
  ["@emotion/react", "emotion"],
  ["@emotion/styled", "emotion"],
  ["@vanilla-extract/css", "vanilla-extract"],
  ["unocss", "unocss"],
  ["@pandacss/dev", "panda"],
];

const LIBRARY_PACKAGES: [RegExp, string][] = [
  [/^@radix-ui\//, "radix"],
  [/^@mui\//, "mui"],
  [/^@chakra-ui\//, "chakra"],
  [/^antd$/, "antd"],
  [/^@mantine\//, "mantine"],
  [/^@headlessui\//, "headless-ui"],
  [/^@ariakit\//, "ariakit"],
  [/^react-aria/, "react-aria"],
  [/^@ui-sdk\//, "ui-sdk"],
];

export interface DesignSystemSummary {
  styling: string[];
  libraries: string[];
  tokens: string[];
  styles: string[];
  components: string[];
  config: string[];
  directories: string[];
}

export function summariseDesignSystem(root: string): DesignSystemSummary {
  const files = walk(root);
  const tokens = files.filter((file) => TOKEN_FILE.test(file));
  const styles = files.filter((file) => STYLE_FILE.test(file) && !MODULE_STYLE.test(file) && (isDesignSystemFile(file) || TOKEN_FILE.test(file)));
  const components = files.filter((file) => COMPONENT_DIR.test(file) && !file.endsWith("/"));
  const config = files.filter((file) => CONFIG_FILE.test(file) || /(^|\/)tailwind\.config\./.test(file));
  const directories = unique([
    ...["components/ui", "src/components/ui", "design-system", "src/design-system"].filter((dir) => fs.existsSync(path.join(root, dir))),
  ]);
  const packages = readPackages(root);
  const styling = unique([
    files.some((file) => STYLE_FILE.test(file)) ? "css" : "",
    files.some((file) => MODULE_STYLE.test(file)) ? "css-modules" : "",
    files.some((file) => STYLE_FILE.test(file) && hasCustomProperties(root, file)) ? "css-variables" : "",
    ...STYLING_PACKAGES.filter(([name]) => packages.has(name)).map(([, label]) => label),
    files.some((file) => /\.(scss|sass)$/.test(file)) ? "sass" : "",
  ].filter(Boolean));
  const libraries = unique(LIBRARY_PACKAGES.flatMap(([pattern, label]) => [...packages].some((name) => pattern.test(name)) ? [label] : []));
  return {
    styling,
    libraries,
    tokens: clip(tokens),
    styles: clip(styles),
    components: clip(components),
    config: clip(config),
    directories,
  };
}

function walk(root: string, dir = root, out: string[] = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    const relative = path.relative(root, full).split(path.sep).join("/");
    if (entry.isDirectory()) walk(root, full, out);
    else if (entry.isFile()) out.push(relative);
  }
  return out;
}

function readPackages(root: string) {
  const names = new Set<string>();
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    for (const group of [pkg.dependencies, pkg.devDependencies]) {
      for (const name of Object.keys(group ?? {})) names.add(name);
    }
  } catch {}
  return names;
}

function hasCustomProperties(root: string, file: string) {
  try {
    return /--[A-Za-z]/.test(fs.readFileSync(path.join(root, file), "utf8").slice(0, READ_LIMIT));
  } catch {
    return false;
  }
}

function clip(files: string[]) {
  return unique(files).slice(0, FILE_LIMIT);
}

function unique(values: string[]) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}
