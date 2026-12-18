// Owner of the private Pro repository, decided at build time from data/config.json.
// Pro has its own switch (pro.enabled, off by default): filling in GitHub Sponsors only to receive donations
// does not open Pro. When on, the repository lives in the sponsored account, because GitHub Sponsors only gives access to its repositories.

interface ProConfig {
  funding?: { githubSponsors?: unknown }
  pro?: { enabled?: unknown }
}

export function proOwner(config: ProConfig | null | undefined): string {
  if (config?.pro?.enabled !== true) return ''
  const account = String(config.funding?.githubSponsors ?? '').trim()
  return /^[A-Za-z0-9-]{1,39}$/.test(account) ? account : ''
}
