// Ids da checagem de segurança, os mesmos de scripts/seguranca-regras.mjs.
export const SEG_IDS = {
  checks: ["origem","licenca","manutencao","popular","comunidade","oficial","comandos","conteudo"],
  achados: ["script-internet","sudo","apaga-arquivos","envia-dados","credenciais","injecao","ofuscado","hooks","telemetria","sem-licenca","nao-comercial","arquivado","parado","novo"],
} as const
