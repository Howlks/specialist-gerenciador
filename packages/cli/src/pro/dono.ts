// Dono do repositório privado do Pro, decidido na hora do build a partir do data/config.json.
// O Pro tem a própria chave (pro.ligado, desligada por padrão): preencher o GitHub Sponsors só para receber doações
// não abre o Pro. Ligado, o repositório fica na conta patrocinada, porque o GitHub Sponsors só dá acesso a repositório dela.

interface ConfigPro {
  apoio?: { githubSponsors?: unknown }
  pro?: { ligado?: unknown }
}

export function donoDoPro(config: ConfigPro | null | undefined): string {
  if (config?.pro?.ligado !== true) return ''
  const conta = String(config.apoio?.githubSponsors ?? '').trim()
  return /^[A-Za-z0-9-]{1,39}$/.test(conta) ? conta : ''
}
