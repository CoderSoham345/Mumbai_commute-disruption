import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "@babel/parser";

export function findImportViolations(source, file) {
  const ast = parse(source, {
    sourceType: "module",
    plugins: ["typescript"],
    createImportExpressions: true,
  });
  const violations = [];

  function visit(node) {
    if (!node || typeof node !== "object") return;
    if (["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"].includes(node.type)) {
      const specifier = node.source;
      if (specifier?.type === "StringLiteral" &&
          (specifier.value.startsWith("./") || specifier.value.startsWith("../")) &&
          !specifier.value.endsWith(".js")) {
        violations.push({ file, line: specifier.loc.start.line, specifier: specifier.value });
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (["loc", "extra", "comments", "leadingComments", "trailingComments", "innerComments"].includes(key)) continue;
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === "object") visit(value);
    }
  }

  visit(ast.program);
  return violations;
}

export function scanDirectory(directory) {
  const violations = [];
  function scan(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) scan(path);
      else if (entry.isFile() && entry.name.endsWith(".ts")) {
        const file = relative(process.cwd(), path).replaceAll("\\", "/");
        try {
          violations.push(...findImportViolations(readFileSync(path, "utf8"), file));
        } catch (error) {
          throw new Error(`${file}: ${error.message}`);
        }
      }
    }
  }
  scan(directory);
  return violations;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const directory = resolve(process.argv[2] ?? "api");
  try {
    const violations = scanDirectory(directory);
    for (const { file, line, specifier } of violations) {
      console.error(`${file}:${line}: relative import "${specifier}" must end in .js`);
    }
    if (violations.length) process.exitCode = 1;
    else console.log("Relative API imports have valid .js extensions.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
