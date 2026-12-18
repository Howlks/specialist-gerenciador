// Keys the manager window and the site keep in the browser's storage.

/**
 * The keys: the window key of the manager window (`localStorage` of 127.0.0.1:<port>), the site's Google session and
 * profile, and the GitHub username typed on the site's account page (site/account-page.md R15).
 */
export const STORAGE_KEYS = {
  windowKey: 'sa-window-key',
  account: 'sa-account',
  profile: 'sa-profile',
  githubLogin: 'sa-github-login',
} as const
