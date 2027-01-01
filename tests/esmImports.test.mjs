import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { findImportViolations, scanDirectory } from "../scripts/check-esm-imports.mjs";

test("checks relative imports and re-exports while ignoring comments and packages", () => {
  const source = [
    'import type { A } from "./types";',
    'import {',
    '  B',
    '} from "../lib/b.js";',
    'import "./side-effect";',
    'export * from "./other";',
    'export { C } from "./c.js";',
    'import "some-package";',
    '// import X from "./ignored";',
    "const text = 'import X from \"./ignored\"';",
    'const lazy = import("./lazy");',
  ].join("\n");
  const errors = findImportViolations(source, "api/example.ts");
  assert.deepEqual(errors.map(({ line, specifier }) => [line, specifier]), [
    [1, "./types"], [5, "./side-effect"], [6, "./other"], [11, "./lazy"],
  ]);
});

test("scans nested TypeScript files and returns a failing exit code", () => {
  const dir = mkdtempSync(join(tmpdir(), "esm-imports-"));
  try {
    mkdirSync(join(dir, "nested"));
    writeFileSync(join(dir, "nested", "example.ts"), 'import "./missing";');
    writeFileSync(join(dir, "ok.ts"), 'import "./valid.js";');
    assert.equal(scanDirectory(dir).length, 1);
    const result = spawnSync(process.execPath, ["scripts/check-esm-imports.mjs", dir], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /example\.ts:1:.*missing/);
    writeFileSync(join(dir, "nested", "example.ts"), 'import "./missing.js";');
    const passing = spawnSync(process.execPath, ["scripts/check-esm-imports.mjs", dir], { encoding: "utf8" });
    assert.equal(passing.status, 0, passing.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
