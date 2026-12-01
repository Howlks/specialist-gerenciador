// Owner of the private Pro repository, decided at build time from data/config.json.
// Pro has its own switch (pro.ligado, off by default): filling in GitHub Sponsors only to receive donations
// does not open Pro. When on, the repository lives in the sponsored account, because GitHub Sponsors only gives access to its repositories.

interface ProConfig {
  apoio?: { githubSponsors?: unknown }
  pro?: { ligado?: unknown }
}

export function proOwner(config: ProConfig | null | undefined): string {
  if (config?.pro?.ligado !== true) return ''
  const account = String(config.apoio?.githubSponsors ?? '').trim()
  return /^[A-Za-z0-9-]{1,39}$/.test(account) ? account : ''
}
