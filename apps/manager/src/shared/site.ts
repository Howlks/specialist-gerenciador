// The site's origin, one copy for the agent and the window: the window's content policy (img-src and media-src) accepts
// only this origin, and the window builds the preview addresses from it. tests/agent/media.test.ts ties it to
// data/config.json (marca.url), where the catalog's `site` comes from, so a domain change fails the build here first.
export const SITE_ORIGIN = 'https://specialistagent.com.br'
