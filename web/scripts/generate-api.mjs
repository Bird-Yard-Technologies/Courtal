// Generates src/lib/api/schema.ts from ../api/openapi.yaml.
//   node scripts/generate-api.mjs           write the file
//   node scripts/generate-api.mjs --check   fail if the file is not up to date with the contract (for CI)
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import openapiTS, { astToString } from "openapi-typescript";

const contract = new URL("../../api/openapi.yaml", import.meta.url);
const target = new URL("../src/lib/api/schema.ts", import.meta.url);

const header = [
  "// Generated from api/openapi.yaml by `npm run api:generate`. Do not edit by hand.",
  "// The contract is owned by agent A; ask for changes on the Jira story.",
  "",
  "",
].join("\n");

const ast = await openapiTS(contract);
const generated = (header + astToString(ast)).replace(/\r\n/g, "\n");
const targetPath = fileURLToPath(target);

if (process.argv.includes("--check")) {
  const current = await readFile(target, "utf8").catch(() => "");
  if (current.replace(/\r\n/g, "\n") !== generated) {
    console.error(`${targetPath} is out of date with api/openapi.yaml. Run: npm run api:generate`);
    process.exit(1);
  }
  console.log("API types are up to date with api/openapi.yaml.");
} else {
  await writeFile(target, generated, "utf8");
  console.log(`Wrote ${targetPath}`);
}
