#!/usr/bin/env node
// Old shortcut: builds only the data in catalog/ (the Actions still call this file).
// The full site comes out with npm run build (data + Next in apps/web/out).
import { principal } from "./dados.mjs";

await principal();
