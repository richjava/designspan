import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cacheHome, cloneDirectory, gitLines, gitText, insidePath, isLocalFile, isUnder, linkDirectory, linkOrCopyFile, samePath } from "../src/core/platform";

describe("platform helpers", () => {
  let tmp: string;

  afterEach(() => {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("uses the user cache for each platform", () => {
    const home = path.join("Users", "dev");
    expect(cacheHome({}, "darwin", home)).toBe(path.join(home, "Library", "Caches", "cockpit"));
    expect(cacheHome({ LOCALAPPDATA: path.join("C:", "Users", "dev", "AppData", "Local") }, "win32", home)).toBe(path.join("C:", "Users", "dev", "AppData", "Local", "cockpit"));
    expect(cacheHome({ COCKPIT_CACHE_DIR: path.join(home, "custom") }, "win32", home)).toBe(path.join(home, "custom"));
  });

  it("normalises Git output and treats child paths as inside the project", () => {
    expect(gitText("main\r\n")).toBe("main");
    expect(gitLines("refs/heads/main\r\nrefs/cockpit/one\r\n")).toEqual(["refs/heads/main", "refs/cockpit/one"]);
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-platform-")));
    const child = path.join(tmp, "src", "card.tsx");
    fs.mkdirSync(path.dirname(child));
    fs.writeFileSync(child, "card\n");
    expect(insidePath(tmp, child)).toBe(true);
    expect(insidePath(tmp, path.join(tmp, "..", "outside.tsx"))).toBe(false);
    expect(isUnder(tmp, child)).toBe(true);
    expect(samePath(tmp, tmp)).toBe(true);
    expect(isLocalFile(tmp, path.join(tmp, "src/card.tsx").replaceAll("\\", "/"))).toBe(true);
  });

  it("clones a directory and links a directory and a file", () => {
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-platform-")));
    const from = path.join(tmp, "from");
    const clone = path.join(tmp, "clone");
    const linked = path.join(tmp, "linked");
    const file = path.join(tmp, ".env");
    const mounted = path.join(tmp, "mounted.env");
    fs.mkdirSync(path.join(from, "pkg"), { recursive: true });
    fs.writeFileSync(path.join(from, "pkg", "index.js"), "export default 1;\n");
    fs.writeFileSync(file, "SECRET=1\n");
    cloneDirectory(from, clone);
    expect(fs.readFileSync(path.join(clone, "pkg", "index.js"), "utf8")).toBe("export default 1;\n");
    linkDirectory(from, linked);
    expect(fs.readFileSync(path.join(linked, "pkg", "index.js"), "utf8")).toBe("export default 1;\n");
    linkOrCopyFile(file, mounted);
    expect(fs.readFileSync(mounted, "utf8")).toBe("SECRET=1\n");
  });
});
