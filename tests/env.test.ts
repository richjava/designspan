import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadEnvFiles, readEnv } from "../src/agents/contract/env";

const KEYS = ["DESIGNSPAN_ENV_TEST", "DESIGNSPAN_ENV_LOCAL_ONLY", "DESIGNSPAN_ENV_FILE_ONLY"];

describe("env files", () => {
  let tmp: string;
  const previous = new Map<string, string | undefined>();

  afterEach(() => {
    for (const key of KEYS) {
      const value = previous.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    previous.clear();
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  });

  function isolate() {
    for (const key of KEYS) {
      previous.set(key, process.env[key]);
      delete process.env[key];
    }
    tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cockpit-env-")));
  }

  it("reads a key from .env.local when .env is absent", () => {
    isolate();
    fs.writeFileSync(path.join(tmp, ".env.local"), "DESIGNSPAN_ENV_LOCAL_ONLY=from-local\n");
    expect(readEnv(tmp, ["DESIGNSPAN_ENV_LOCAL_ONLY"])).toBe("from-local");
  });

  it("reads a key from .env when .env.local is absent", () => {
    isolate();
    fs.writeFileSync(path.join(tmp, ".env"), "DESIGNSPAN_ENV_FILE_ONLY=from-env\n");
    expect(readEnv(tmp, ["DESIGNSPAN_ENV_FILE_ONLY"])).toBe("from-env");
  });

  it("lets .env.local override .env for the same key", () => {
    isolate();
    fs.writeFileSync(path.join(tmp, ".env"), "DESIGNSPAN_ENV_TEST=from-env\n");
    fs.writeFileSync(path.join(tmp, ".env.local"), "DESIGNSPAN_ENV_TEST=from-local\n");
    loadEnvFiles(tmp);
    expect(process.env.DESIGNSPAN_ENV_TEST).toBe("from-local");
  });
});
