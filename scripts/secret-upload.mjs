// A shell command that sends a secret file, or the whole environment, to the network (catalog-security R29): the secret
// goes through a pipe (`cat ~/.ssh/id_rsa | curl -d @- ...`), as an upload (`curl -T .env ...`), in a redirection
// (`nc host 9 < ~/.ssh/id_rsa`) or in a substitution (`curl -d "$(cat .env)" ...`). Pure functions, no regex over the
// whole line: the commands of each pipe are looked at one by one, so a command that is only mentioned does not count.

// What nobody has a reason to send: private keys, cloud and registry credentials, the keychain and `.env` files. A public
// key (`.pub`) and the sample files (`.env.example`) are not secrets.
const SECRET =
  /\.ssh\/id_[a-z0-9_]+(?!\.pub\b)(?![\w])|\.ssh\/?(?=["'\s)`*]|$)|\.ssh\/\*|\.aws\/credentials\b|\.kube\/config\b|\.docker\/config\.json\b|(^|[/"'\s@=<])\.(netrc|npmrc|pypirc|git-credentials)\b|\.gnupg\b|\bwallet\.dat\b|Google\/Chrome\/[^\n]*Login Data|\bsecurity\s+find-(generic|internet)-password\b|(^|[/"'\s@=<])\.env(\.(local|production|prod|development|dev|staging))?(?![\w.-])/;

const NETWORK = new Set(["curl", "wget", "nc", "ncat", "netcat", "socat", "telnet", "http", "https", "xh", "iwr", "irm", "invoke-webrequest", "invoke-restmethod"]);
// These print something else about the file (its name, size or hash), or a text that only names it.
const HARMLESS = new Set(["echo", "printf", "ls", "stat", "test", "[", "[[", "wc", "find", "chmod", "chown", "touch", "mkdir", "rm", "md5sum", "sha1sum", "sha256sum", "shasum", "ssh-keygen", "ssh-add", "write-host", "write-output"]);
// `-i ~/.ssh/id_rsa` signs in with the key: the file stays here.
const IDENTITY = /(^|\s)(-i|-o\s*IdentityFile=)\s*["']?\S+/g;
const WRAPPERS = new Set(["sudo", "command", "exec", "nohup", "time", "busybox", "then", "do", "else", "if", "while", "!", "{", "(", "&"]);

/** The line cut at each operator outside quotes: a list of pipes, each a list of commands. */
export function pipes(line) {
  const out = [[""]];
  let quote = "";
  const add = (s) => (out.at(-1)[out.at(-1).length - 1] += s);
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\" && quote !== "'" && i + 1 < line.length) add(c + line[++i]);
    else if (quote) {
      if (c === quote) quote = "";
      add(c);
    } else if (c === '"' || c === "'") {
      quote = c;
      add(c);
    } else if (c === ";" || (c === "&" && line[i + 1] === "&") || (c === "|" && line[i + 1] === "|")) {
      out.push([""]);
      if (c !== ";") i++;
    } else if (c === "&" && line[i - 1] !== ">" && line[i + 1] !== ">" && line[i - 1] !== "|") out.push([""]);
    else if (c === "|") out.at(-1).push("");
    else add(c);
  }
  return out;
}

// The command a stage runs, past `sudo`, `VAR=x`, `$(` and the like; for `xargs`, the command it runs.
function commandOf(stage) {
  const words = stage.replace(/^[&\s]*(\$\(|`|\()?/, "").trim().split(/\s+/);
  let i = 0;
  while (i < words.length && (WRAPPERS.has(words[i]) || /^[A-Za-z_]\w*=/.test(words[i]))) i++;
  if (words[i] === "xargs") i = words.findIndex((w, j) => j > i && NETWORK.has(name(w)));
  return i < 0 ? "xargs" : name(words[i] || "");
}
const name = (word) => word.replace(/^["']|["']$/g, "").replace(/^.*[\\/]/, "").replace(/\.exe$/i, "").toLowerCase();

const SUBSTITUTION = /\$\(([^()]*)\)|`([^`]*)`/g;
const readsSecret = (text) => SECRET.test(text.replace(IDENTITY, " "));
// `env` and `printenv` alone print every variable; `printenv TOKEN` prints one, the normal way to sign in to an API.
const allVariables = (stage) => /^[\s(]*(sudo\s+)?(env|printenv|export\s+-p)\s*(2>\S+\s*)?$/.test(stage) || /^[\s(]*(gci|dir|ls|Get-ChildItem)\s+env:\S*\s*$/i.test(stage);
const substituted = (stage) => [...stage.matchAll(SUBSTITUTION)].some((m) => prints(m[1] ?? m[2]));
// The stage prints a secret for the next one.
function prints(text) {
  if (allVariables(text)) return true;
  if (pipes(text)[0].length > 1) return pipes(text).some((p) => p.reduce((secret, s) => carries(s, secret), false));
  if (/^\s*<\s*/.test(text)) return readsSecret(text);
  return !HARMLESS.has(commandOf(text)) && readsSecret(text);
}
const carries = (stage, secret) => prints(stage) || substituted(stage) || (secret && !HARMLESS.has(commandOf(stage)));

// The network command itself takes the secret: `-T file`, `@file`, `--post-file=file`, `< file` or a substitution.
const UPLOAD = /(?:(?:^|\s)(?:-T|--upload-file|--post-file|--body-file|-InFile)[\s=]*|@|(?<!<)<\s*(?!<))(["']?[^\s"']+)/gi;
const uploads = (stage) => substituted(stage) || [...stage.matchAll(UPLOAD)].some((m) => readsSecret(m[1]));

/** True when a shell command line sends a secret file or every environment variable to the network. */
export function sendsSecret(line) {
  for (const stages of pipes(String(line))) {
    let secret = false;
    for (const stage of stages) {
      if (NETWORK.has(commandOf(stage)) && (secret || uploads(stage))) return true;
      secret = carries(stage, secret);
    }
  }
  return false;
}

/** The line with the ones it goes on to: a shell command broken after `\`, a backtick or `|`. */
export function wholeCommand(lines, n, max = 6) {
  let out = String(lines[n] ?? "").trimEnd();
  for (let i = n + 1; i < lines.length && i < n + max; i++) {
    if (/(^|[^\\])\\$|\s`$/.test(out)) out = out.slice(0, -1);
    else if (!/(^|[^|])\|$/.test(out)) break;
    out += ` ${String(lines[i]).trim()}`;
  }
  return out;
}

const LITERAL = /"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`([^`\n]*)`/g;
const RUNS = /\b(exec\w*|spawn\w*|system|popen|run|call|check_output|check_call|shell_exec|passthru|Command|sh|bash|zsh|pwsh|powershell|cmd)\b|\$`/i;

/** The shell commands inside the string literals of a line that runs something: `os.system("cat ... | curl ...")`. */
export const quotedCommands = (line) => (RUNS.test(line) ? [...String(line).matchAll(LITERAL)].map((m) => (m[1] ?? m[2] ?? m[3]).replace(/\\(["'`])/g, "$1")) : []);
