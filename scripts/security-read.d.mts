// Types of scripts/security-read.mjs for the TypeScript modules that import it (packages/core/src/node/skill-draft.ts,
// spec core/create-skill.md R6). Only the parts those modules use are declared; add the others when a module needs them.

export type FindingLevel = "info" | "atencao" | "risco";

export interface ReadFinding {
  id: string;
  nivel: FindingLevel;
  arquivo?: string;
  linha?: number;
  trecho?: string;
  pacote?: string;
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

export declare function scanReadFiles(
  files: readonly ReadFile[],
  repo?: string,
  options?: { cited?: Iterable<string>; paths?: readonly string[]; max?: number },
): { achados: ReadFinding[]; pacotes: FoundPackage[] };

export declare function overallLevel(findings: readonly { nivel?: string }[]): "ok" | "atencao" | "risco";

// The folder reading (packages/core/src/node/analise.ts, analyze-outside-item R2 and R3): which paths are read, in which order.
export declare const CODE: RegExp;
export declare const IGNORE: RegExp;
export declare function citedFiles(filePath: string, text: string): string[];
export declare function isBinary(filePath: string): boolean;
export declare function isOtherSource(filePath: string): boolean;
export declare function isPackageJson(filePath: string): boolean;
export declare function isRelevant(filePath: string): boolean;
export declare function readOrder(cited?: ReadonlySet<string>): (a: { caminho: string }, b: { caminho: string }) => number;
