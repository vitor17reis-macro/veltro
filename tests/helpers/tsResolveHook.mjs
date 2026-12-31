// Regista hook nativo Node.js ESM para resolver imports relativos sem extensão (.ts / /index.ts)
// necessários para compatibilidade simultânea entre tsc 4.9 (--noEmit), Vite 8 e Node 22 --test.
import { register } from "node:module";

register("./tsResolveLoader.mjs", import.meta.url);
