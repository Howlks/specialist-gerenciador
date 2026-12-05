// The site's origin, one copy for the agent and the window: the window's content policy (img-src and media-src) accepts
// only this origin, and the window builds the preview addresses from it. tests/agent/media.test.ts ties it to
// data/config.json (marca.url), where the catalog's `site` comes from, so a domain change fails the build here first.
export const SITE_ORIGIN = 'https://specialistagent.com.br'

/**
 * The owner's switch for the YouTube thumbnails in the window (drawer-and-media.md R27), one rule for the agent (the
 * content policy) and the window (the video card): only `true` in the feed's `app.videoThumbnails` turns it on.
 */
export const videoThumbnailsOn = (feed: { app?: { videoThumbnails?: unknown } } | null | undefined) => feed?.app?.videoThumbnails === true

/** The product repository on GitHub, the default of the sidebar's GitHub link (community.md R10), and the `owner/name` rule the feed's `github.repo` must follow. */
export const PRODUCT_REPO = 'Howlks/specialist-gerenciador'
export const GITHUB_REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/
