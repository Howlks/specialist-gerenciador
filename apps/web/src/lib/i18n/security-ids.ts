// Security check ids, the same as in scripts/security-rules.mjs.
export const SECURITY_IDS = {
  checks: ["origem","licenca","manutencao","popular","comunidade","oficial","comandos","conteudo"],
  findings: ["script-internet","sudo","apaga-arquivos","envia-dados","credenciais","injecao","ofuscado","hooks","telemetria","sem-licenca","nao-comercial","arquivado","parado","novo","texto-oculto","instrucao-escondida","baixa-e-executa","comando-ao-carregar","pacote-malicioso","pacote-inexistente","pacote-vulneravel","pacote-recente","pos-instalacao","binario","instrucao-nao-lida"],
} as const
