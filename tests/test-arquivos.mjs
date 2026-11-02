// Nomes de arquivo que só mudam por maiúscula ou minúscula se confundem no Windows e no Mac.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { basename, dirname } from "node:path";

test("nenhum par de arquivos na mesma pasta com o mesmo nome em maiúsculas e minúsculas diferentes", () => {
  const arquivos = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
  const vistos = new Map();
  const conflitos = [];
  for (const f of arquivos) {
    const nome = basename(f).split(".")[0];
    const chave = `${dirname(f)}/${nome.toLowerCase()}`;
    const outro = vistos.get(chave);
    if (outro && outro !== nome) conflitos.push(`${dirname(f)}: ${outro} e ${nome}`);
    else vistos.set(chave, nome);
  }
  assert.deepEqual(conflitos, []);
});
