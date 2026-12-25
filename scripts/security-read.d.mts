// Types of scripts/security-read.mjs for the TypeScript modules that import it (packages/core/src/node/skill-draft.ts,
// spec core/create-skill.md R6). Only the parts those modules use are declared; add the others when a module needs them.

export type FindingLevel = "info" | "warning" | "risk";

export interface ReadFinding {
  id: string;
  level: FindingLevel;
  file?: string;
  linha?: number;
  trecho?: string;
  package?: string;
}

export interface ReadFile {
  caminho: string;
  texto: string;
}

export interface FoundPackage {
  eco: "npm" | "PyPI";
  nome: string;
  versao: string | null;
}

export declare const MAX_FINDINGS: number;
export declare const PACKAGES_TOTAL_MS: number;
export declare const RULES_VERSION: number;

// The analysis of a folder or an address (packages/core/src/node/analyze-outside.ts, analyze-outside-item R6 to R10).
export declare function githubAddress(text: unknown): { owner: string; name: string; repo: string } | null;
export declare function queryPackage(p: FoundPackage, options?: { fetch?: typeof fetch }): Promise<object>;
export declare function checkPackages(
  list: readonly FoundPackage[],
  options?: { query?: (p: FoundPackage) => Promise<object>; max?: number; totalMs?: number; now?: () => number },
): Promise<{ findings: (ReadFinding & { advisories?: string[] })[]; unanswered: FoundPackage[] }>;
export declare function buildSecurity(options: {
  item: { repo: string; i: unknown };
  stats?: { stars?: number; license?: string; push?: string; archived?: boolean };
  conteudo?: { regras: number; read: number; checkedAt: string; commit?: string; findings: readonly ReadFinding[] } | null;
  dePacotes?: readonly ReadFinding[];
  hoje?: number;
  starThreshold?: number;
  outsideCatalog?: boolean;
}): {
  level: "ok" | "warning" | "risk";
  checkedAt: string | null;
  checks: { id: string; ok: boolean | null }[];
  findings: (ReadFinding & { advisories?: string[] })[];
};

export declare function scanReadFiles(
  files: readonly ReadFile[],
  repo?: string,
  options?: { cited?: Iterable<string>; agentFiles?: ReadonlySet<string>; paths?: readonly string[]; unread?: readonly ReadFinding[]; max?: number },
): { findings: ReadFinding[]; pacotes: FoundPackage[] };

export declare function overallLevel(findings: readonly { level?: string }[]): "ok" | "warning" | "risk";

// The folder reading (packages/core/src/node/analise.ts, analyze-outside-item R2 and R3): which paths are read, in which order.
export declare const CODE: RegExp;
export declare const IGNORE: RegExp;
export declare function citedFiles(filePath: string, text: string): string[];
export declare function isAgentText(text: string): boolean;
export declare function isBinary(filePath: string): boolean;
export declare function isOtherSource(filePath: string): boolean;
export declare function isPackageJson(filePath: string): boolean;
export declare function isRelevant(filePath: string): boolean;
export declare function readOrder(cited?: ReadonlySet<string>, agents?: ReadonlySet<string>): (a: { caminho: string }, b: { caminho: string }) => number;
