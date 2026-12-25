// Feed read by the local agent (catalog/app.json, published on the site at /app.json): the agent version and package,
// affiliates and support. It carries only public data, field by field: never the person in charge,
// e-mail, CNPJ or the Pix key (the app only needs to know whether Pix exists). No ads and no paid sponsorship.

import { cloudOffer } from "../packages/core/src/affiliates.ts";
import { readGithubCounts } from "../packages/core/src/github-repo.ts";

const text = (v) => (typeof v === "string" ? v : "");

// Agent package: only from the Releases of this repository, with the sha256 that the agent and the installers check.
// Accepted: Howlks/specialist-gerenciador and, during the owner transition (see docs/PUBLISHING.md), the old name
// HerbertJulio/specialist-agent, which redirects here. Never Howlks/specialist-agent: it is another repository.
// Same rule as isPackageUrl in apps/manager/src/agent/agent-package.ts.
export function agentPackage(agent) {
  const url = text(agent && agent.url);
  const sha256 = text(agent && agent.sha256).toLowerCase();
  const ok = /^https:\/\/github\.com\/(?:Howlks\/specialist-gerenciador|HerbertJulio\/specialist-agent)\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/.test(url) && /^[0-9a-f]{64}$/.test(sha256);
  return ok ? { url, sha256 } : { url: "", sha256: "" };
}

/**
 * `programs`: data/affiliates.json. Only the cloud GPU offer goes into the feed: the manager is computer software, and
 * the Amazon program forbids its links there (site/recommended.md R10).
 */
export function buildAppFeed({ config, programs, now = new Date() }) {
  const app = config.app || {};
  const affiliates = config.affiliates || {};
  const funding = config.funding || {};
  return {
    version: 1,
    generatedAt: now.toISOString(),
    app: {
      version: text(app.version),
      agent: agentPackage(app.agent),
      // The window's video thumbnails (i.ytimg.com): an outside request, so only on when the owner turns it on.
      ...(app.videoThumbnails === true ? { videoThumbnails: true } : {}),
    },
    affiliates: {
      notice: text(affiliates.notice),
      noticeEn: text(config.en?.affiliateNotice),
      cloud: cloudOffer(programs),
    },
    funding: { githubSponsors: text(funding.githubSponsors), hasPix: !!(funding.pix && funding.pix.key) },
    courses: !!(config.courses && config.courses.show === true),
  };
}

/**
 * The product repository counts the window shows (manager/community.md R11), from catalog/repo.json: added to the feed
 * after the data build reads them, through the core's rule (readGithubCounts): a repo that is not owner/name leaves
 * github out; a count that is not a whole number of 0 or more goes as null (unknown).
 */
export function githubOf(repo) {
  const github = readGithubCounts(repo);
  return github ? { github } : {};
}
