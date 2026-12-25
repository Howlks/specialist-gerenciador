// Where the npm packages an item runs say they were built (`security.packages`, operations/package-provenance.md), with
// the texts in both languages: the site and the manager show the same lines. It is what the registry declares: the
// signature is not checked, and the screens say so.

export interface PackageProvenance {
  /** `npm:<name>@<version>` */
  package: string
  provenance: 'declared' | 'absent'
  /** `owner/name`, when the declaration could be read. */
  builtFrom: string | null
}

const LABEL = /^npm:(?:@[\w.-]+\/)?[\w.-]+@[\w.+-]+$/
const REPO = /^[\w.-]+\/[\w.-]+$/

/** `security.packages` with every field checked; an entry in another form is dropped. */
export function readPackages(value: unknown): PackageProvenance[] {
  if (!Array.isArray(value)) return []
  return (value as { package?: unknown; provenance?: unknown; builtFrom?: unknown }[])
    .filter((x) => !!x && typeof x.package === 'string' && LABEL.test(x.package) && (x.provenance === 'declared' || x.provenance === 'absent'))
    .slice(0, 20)
    .map((x) => ({
      package: x.package as string,
      provenance: x.provenance as PackageProvenance['provenance'],
      builtFrom: x.provenance === 'declared' && typeof x.builtFrom === 'string' && REPO.test(x.builtFrom) ? x.builtFrom : null,
    }))
}

export interface PackagesText {
  title: string
  lines: { package: string; text: string }[]
  note: string
}

/** The "Origem dos pacotes" block of an item, or null when it runs no npm package. `repo` is the item's `owner/name`. */
export function packagesText(value: unknown, repo: string, lang: 'pt' | 'en'): PackagesText | null {
  const list = readPackages(value)
  if (!list.length) return null
  const pt = lang === 'pt'
  const text = (p: PackageProvenance) => {
    if (p.provenance === 'absent') return pt ? 'O npm não informa de onde foi construído.' : 'npm does not say where it was built from.'
    if (!p.builtFrom) return pt ? 'O npm informa a origem, mas não deu para ler qual.' : 'npm declares an origin, but it could not be read.'
    if (p.builtFrom.toLowerCase() === repo.toLowerCase()) return pt ? `Construído a partir de ${p.builtFrom}, o repositório deste projeto.` : `Built from ${p.builtFrom}, this project's repository.`
    return pt ? `Construído a partir de ${p.builtFrom}, um repositório diferente do deste projeto.` : `Built from ${p.builtFrom}, a different repository from this project's.`
  }
  return {
    title: pt ? 'Origem dos pacotes' : 'Where the packages come from',
    lines: list.map((p) => ({ package: p.package, text: text(p) })),
    note: pt ? 'É o que o npm declara. A assinatura não foi conferida.' : 'This is what npm declares. The signature was not checked.',
  }
}
