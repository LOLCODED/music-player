import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { zipSync } from "fflate";

export function zipDirectory(directory) {
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();
  return Buffer.from(
    zipSync(Object.fromEntries(files.map((file) => [path.relative(directory, file).split(path.sep).join("/"), readFileSync(file)])))
  );
}
