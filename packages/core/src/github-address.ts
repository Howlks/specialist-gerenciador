/**
 * A GitHub repository address (submit-by-url R2, analyze-outside-item R1): `https://github.com/<owner>/<name>`, with an
 * optional `.git` and trailing `/`. Another host (`github.com.outro.example` too), `http`, a user or port, `www`, a path
 * after the repository (`/tree/main/x`), `?`, `#` and spaces are refused. Returns `{ owner, name, repo }` or null. No
 * Node here: the manager's window uses it too.
 */
export function githubAddress(text: unknown): { owner: string; name: string; repo: string } | null {
  const m = /^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\/([\w.-]+?)(?:\.git)?\/?$/.exec(typeof text === 'string' ? text : '')
  if (!m) return null
  const [, owner, name] = m as unknown as [string, string, string]
  if (name.length > 100 || name === '.' || name === '..') return null
  return { owner, name, repo: `${owner}/${name}` }
}
