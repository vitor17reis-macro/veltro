import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
  if (isRelative && context.parentURL && context.parentURL.startsWith("file:")) {
    const parentDir = path.dirname(fileURLToPath(context.parentURL));
    const base = path.resolve(parentDir, specifier);

    // 1. Extensionless relative import -> prefer .ts, then /index.ts
    if (!path.extname(specifier)) {
      if (fs.existsSync(`${base}.ts`)) {
        return nextResolve(pathToFileURL(`${base}.ts`).href, context);
      }
      if (fs.existsSync(path.join(base, "index.ts"))) {
        return nextResolve(pathToFileURL(path.join(base, "index.ts")).href, context);
      }
    }

    // 2. Legacy .js specifier whose source was migrated to .ts
    if (specifier.endsWith(".js") && !fs.existsSync(base)) {
      const tsPath = `${base.slice(0, -3)}.ts`;
      if (fs.existsSync(tsPath)) {
        return nextResolve(pathToFileURL(tsPath).href, context);
      }
    }
  }
  return nextResolve(specifier, context);
}
