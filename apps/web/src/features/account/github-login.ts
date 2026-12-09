// The GitHub username of the account page's author section (docs/specs/site/account-page.md R15, local-state.md R19):
// kept only in this browser's localStorage, never in the Drive file.
import { readGitHubLogin } from '@specialist-agent/core/author-projects'
import { STORAGE_KEYS } from '@specialist-agent/core/storage-keys'
import { readJSON, removeKey, writeJSON } from '@/lib/storage'

/** The stored username, or '' when there is none or it is not a GitHub login. */
export const loadGitHubLogin = (): string => readGitHubLogin(readJSON(STORAGE_KEYS.githubLogin))

/** Saves a typed username when it is a GitHub login and returns it; returns '' and saves nothing otherwise. */
export function saveGitHubLogin(typed: string): string {
  const login = readGitHubLogin(typed)
  if (login) writeJSON(STORAGE_KEYS.githubLogin, login)
  return login
}

/** "Esquecer": removes the stored username. */
export const forgetGitHubLogin = (): void => removeKey(STORAGE_KEYS.githubLogin)
