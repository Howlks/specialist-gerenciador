// Values written into the scripts that run before the first paint (inline in the HTML). JSON alone is not enough there:
// a "<" could close the script tag, and U+2028 or U+2029 end a line in older JavaScript engines. They become \u escapes,
// which JSON and JavaScript read back as the same characters (docs/specs/site/local-state.md R16).
const LINE = String.fromCharCode(0x2028)
const PARAGRAPH = String.fromCharCode(0x2029)
const ESCAPES: Record<string, string> = { '<': '\\u003C', '>': '\\u003E', [LINE]: '\\u2028', [PARAGRAPH]: '\\u2029' }
const UNSAFE = new RegExp(`[${Object.keys(ESCAPES).join('')}]`, 'g')

/** `value` as a JavaScript literal that is safe inside an inline `<script>`. */
export function scriptValue(value: unknown): string {
  return JSON.stringify(value).replace(UNSAFE, (c) => ESCAPES[c]!)
}
