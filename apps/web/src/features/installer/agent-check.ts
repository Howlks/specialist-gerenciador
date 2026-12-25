// The check of an agent file's header inside the install scripts (docs/specs/core/agents-in-catalog.md R3, R10). A script
// has no reader of YAML, so it takes only the plainest header: one field per line, the compared ones written exactly as the
// catalog has them. Any other form is not copied, and the script names the app, whose `readAgentHeader` reads more of them.
import type { AgentFile } from '@specialist-agent/core/types'

/** The fields that only describe the agent, as `DESCRIPTIVE` in the core. */
const DESCRIPTIVE = 'description|color|emoji|vibe|author|services'
/** A value that needs no quotes in YAML, in a shell or in a pattern. The rest stays with the app. */
const PLAIN = /^[A-Za-z0-9][A-Za-z0-9 _-]*$/

/** The compared lines as the catalog has them; null when one of them is not plain enough for a script. */
function expected(a: AgentFile): { name: string; tools: string; model: string } | null {
  if (![a.name, a.model ?? 'x', ...(a.tools ?? [])].every((x) => PLAIN.test(x) && !/ $|--/.test(x))) return null
  return { name: `name: ${a.name}`, tools: a.tools ? `tools: ${a.tools.join(', ')}` : '', model: a.model ? `model: ${a.model}` : '' }
}

/** A condition of bash, true when the header of `file` (already quoted) asks for what the catalog showed. */
export function macAgentCheck(file: string, a: AgentFile): string {
  const e = expected(a)
  if (!e) return 'false'
  const value = `/^(${DESCRIPTIVE}): +([^][ "\\047{}&*!|>?%@\`#-]|"[^"\\\\]*" *$|\\047[^\\047]*\\047 *$)/`
  const awk =
    '{ sub(/\\r$/, "") } NR == 1 { if ($0 != "---") exit; next } ' +
    '$0 == "---" { ok = n == 1 && t == (T != "") && m == (M != ""); exit } /[\\r\\t]|---/ { exit } ' +
    '$0 == N { n++; next } T != "" && $0 == T { t++; next } M != "" && $0 == M { m++; next } ' +
    `${value} { k = $0; sub(/:.*/, "", k); if (k in seen) exit; seen[k] = 1; next } { exit } END { exit !ok }`
  // The NUL byte and the line breaks only some readers know go first: awk would stop at one or not see the other.
  return (
    `[ -f ${file} ] && [ ! -L ${file} ] && tr -d '\\000' < ${file} | cmp -s - ${file} && ` +
    `! LC_ALL=C grep -q -e $'\\302\\205' -e $'\\342\\200\\250' -e $'\\342\\200\\251' ${file} && ` +
    `LC_ALL=C awk -v N="${e.name}" -v T="${e.tools}" -v M="${e.model}" '${awk}' ${file}`
  )
}

/** The same condition in PowerShell. The pattern has no single quote, and `\\u` escapes keep it ASCII. */
export function winAgentCheck(file: string, a: AgentFile): string {
  const e = expected(a)
  if (!e) return '$false'
  const text = '[^\\t\\r\\n\\x00\\x85\\u2028\\u2029]*'
  const before = '(?:(?!---)[^\\n]*\\n)*?'
  const has = (line: string) => (line ? `(?=${before}${line}\\r?\\n)` : '')
  const exact = [e.name, e.tools, e.model].filter(Boolean).join('|')
  const value = `(?:[^\\s\\[\\]"\\x27{}&*!|>?%@\`#-]${text}|"[^"\\\\\\r\\n]*" *|\\x27[^\\x27\\r\\n]*\\x27 *)`
  const line = `(?![^\\n]*---)(?=${text}\\r?\\n)(?:${exact}|(?:${DESCRIPTIVE}): +${value})\\r?\\n`
  const repeated = `(?!${before}([a-z]+):[^\\n]*\\n${before}\\1:)`
  const pattern = `\\A---\\r?\\n${has(e.name)}${has(e.tools)}${has(e.model)}${repeated}(?:${line})+---(?:\\r?\\n|\\z)`
  return `(-not (Get-Item -Force ${file}).LinkType) -and ([IO.File]::ReadAllText((Convert-Path ${file})) -cmatch '${pattern}')`
}
