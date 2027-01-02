import type { ArchitectureModel } from "../architecture/types";
import { posixPath } from "../platform";
import { previewRefresh, type PreviewRefresh } from "./affect";

export interface ChangeRegister {
  files: string[];
  foundations: string[];
  components: string[];
  helpers: string[];
  refresh: PreviewRefresh;
}

const SOURCE = /\.(?:[cm]?[jt]sx?)$/;

function appFile(file: string, appRel: string) {
  const posix = posixPath(file);
  if (!appRel) return posix;
  if (posix === appRel) return "";
  const prefix = `${appRel}/`;
  return posix.startsWith(prefix) ? posix.slice(prefix.length) : posix;
}

function foundationFile(file: string) {
  const base = file.split("/").pop() ?? file;
  if (/\.(css|scss|sass|less)$/.test(file) && !/\.module\.(css|scss|sass|less)$/.test(file)) return true;
  if (/(?:^|\/)(?:globals?|theme|tokens|variables)\.(?:css|scss|sass|less|ts|js|mjs|cjs)$/.test(file)) return true;
  if (/^(tailwind|postcss|next)\.config\./.test(base)) return true;
  if (base === "package.json" || /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/.test(file)) return true;
  return /(?:^|\/)(?:theme|tokens)\.(?:ts|js|mjs|cjs)$/.test(file);
}

function componentFile(file: string, model: ArchitectureModel) {
  if (/(?:^|\/)(?:components\/ui|design-system)\//.test(file) || file.startsWith(".cockpit/previews/")) return true;
  return Object.values(model.nodes).some((node) => node.definition?.source.file === file);
}

export function changeRegister(changedFiles: string[], appRel: string, previous: ArchitectureModel, next: ArchitectureModel, workspace?: string): ChangeRegister {
  const files = changedFiles.map((file) => appFile(file, appRel)).filter(Boolean);
  const foundations = files.filter(foundationFile);
  const components = files.filter((file) => !foundationFile(file) && (componentFile(file, previous) || componentFile(file, next)));
  const helpers = files.filter((file) => !foundations.includes(file) && !components.includes(file) && SOURCE.test(file));
  return {
    files,
    foundations,
    components,
    helpers,
    refresh: previewRefresh(changedFiles, appRel, previous, next, workspace),
  };
}
