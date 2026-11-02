#!/usr/bin/env node
// Atalho antigo: gera só os dados em catalog/ (as Actions ainda chamam este arquivo).
// O site completo sai com npm run build (dados + Next em apps/web/out).
import { principal } from "./dados.mjs";

await principal();
