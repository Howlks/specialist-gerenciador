#!/bin/sh
# Specialist Agent installer for Mac and Linux.
#
#   curl -fsSL https://specialistagent.com.br/install.sh | sh
#
# Installs into your home folder, without sudo:
#   - its own official Node.js from nodejs.org, in a folder for the agent only (the Node of the computer is not used);
#   - the agent, downloaded from the GitHub Releases and checked against the sha256 the site publishes;
#   - the "Specialist Agent" app (Applications on Mac, the applications menu on Linux) and the autostart.
# The code is open: https://github.com/Howlks/specialist-gerenciador
# To uninstall: specialist-agent agent uninstall
set -eu

# Everything is in one function, and only the last line runs it: when the download of this file is cut in the middle
# (curl ... | sh), the function has no end and sh runs nothing at all.
instalar() {
SITE="${SA_SITE:-https://specialistagent.com.br}"
RAIZ="$HOME/.specialist-agent"
TMP="$(mktemp -d 2>/dev/null || mktemp -d -t specialist-agent)"
# Staging folders sit next to the target (same disk): they only become the target when they are complete.
NOVO_NODE="$RAIZ/node.new.$$"
NOVO_PKG="$RAIZ/agent/versions/.new.$$"
# The version and the Node in use only move out by rename (VELHO_*): if something stops halfway, EXIT puts back what was there.
VELHO_NODE="$RAIZ/node.old.$$"
VELHO_PKG="$RAIZ/agent/versions/.old.$$"
DESTINO=""
limpar() {
  if [ -d "$VELHO_NODE" ]; then
    if [ -e "$RAIZ/node" ]; then rm -rf "$VELHO_NODE"; else mv "$VELHO_NODE" "$RAIZ/node" 2>/dev/null || true; fi
  fi
  if [ -d "$VELHO_PKG" ] && [ -n "$DESTINO" ]; then
    if [ -e "$DESTINO" ]; then rm -rf "$VELHO_PKG"; else mv "$VELHO_PKG" "$DESTINO" 2>/dev/null || true; fi
  fi
  rm -rf "$TMP" "$NOVO_NODE" "$NOVO_PKG"
}
# In sh, the script continues after a trapped signal: that is why INT and TERM exit, and the cleanup stays only in EXIT.
trap limpar EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

case "${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}" in pt*) PT=1 ;; *) PT="" ;; esac
diga() { if [ -n "$PT" ]; then printf '  %s\n' "$1"; else printf '  %s\n' "$2"; fi; }
falha() {
  if [ -n "$PT" ]; then printf '\n  \033[31m%s\033[0m\n\n' "$1" >&2; else printf '\n  \033[31m%s\033[0m\n\n' "$2" >&2; fi
  exit 1
}

# One try: $1 into $2 in at most $3 seconds, only by https: curl with TLS 1.2 or newer; without curl, wget (with TLS 1.2
# when it knows the option: BusyBox wget does not). Leaves the exit code in RC, the status in CODIGO, the headers in
# $TMP/respostas and the error in $TMP/erro. Only options that old versions know
# (curl --retry also repeats a 500), and no curl -f: with it, an old curl does not keep the headers of an error.
pedir() {
  RC=0
  : >"$TMP/respostas"
  if command -v curl >/dev/null 2>&1; then
    CODIGO="$(curl -sSL --proto '=https' --tlsv1.2 --connect-timeout 20 --speed-limit 1 --speed-time 30 --max-time "$3" -D "$TMP/respostas" -w '%{http_code}' -o "$2" "$1" 2>"$TMP/erro")" || RC=$?
    if [ "$RC" = 0 ]; then case "$CODIGO" in 2??) ;; *) RC=22; echo "HTTP $CODIGO" >"$TMP/erro" ;; esac; fi
    return "$RC"
  fi
  command -v wget >/dev/null 2>&1 || falha "Preciso do curl ou do wget para baixar." "curl or wget is needed to download."
  AJUDA="$(wget --help 2>&1 || true)"
  ENDERECO="$1" ARQ_SAIDA="$2" SEGUNDOS="$3" PARADA="$3"
  if [ "$PARADA" -gt 30 ]; then PARADA=30; fi
  case "$AJUDA" in
    *--secure-protocol*) set -- wget -S -t 1 -T "$PARADA" --secure-protocol=TLSv1_2 ;;
    *)
      set -- wget
      case "$AJUDA" in *-cqS* | *"-S "*) set -- "$@" -S ;; esac
      case "$AJUDA" in *"-T "*) set -- "$@" -T "$PARADA" ;; esac
      ;;
  esac
  # wget has no limit for the whole download: timeout gives one, where there is one.
  if timeout --foreground 5 true 2>/dev/null; then set -- timeout --foreground "$SEGUNDOS" "$@"
  elif timeout 5 true 2>/dev/null; then set -- timeout "$SEGUNDOS" "$@"
  elif timeout -t 5 true 2>/dev/null; then set -- timeout -t "$SEGUNDOS" "$@"; fi
  LC_ALL=C "$@" -O "$ARQ_SAIDA" "$ENDERECO" >"$TMP/respostas" 2>&1 || RC=$?
  cp "$TMP/respostas" "$TMP/erro"
  CODIGO="$(sed -n -e 's/.*HTTP\/[0-9.]* \([0-9][0-9][0-9]\).*/\1/p' -e 's/.*HTTP ERROR response \([0-9][0-9][0-9]\).*/\1/p' "$TMP/respostas" | tail -n 1)"
  # An old BusyBox says that half a file is a good one.
  if [ "$RC" = 0 ]; then
    TAMANHO="$(awk '/^[ \t]*HTTP\// { t = 0 } tolower($1) == "content-length:" { t = $2 + 0 } END { print t + 0 }' "$TMP/respostas")"
    if [ "$(wc -c <"$ARQ_SAIDA")" -lt "$TAMANHO" ]; then RC=4; echo "connection closed" >>"$TMP/erro"; fi
  fi
  return "$RC"
}

# True when the failed try was a hiccup of the server: 429, 502, 503, 504, a time out or a connection that dropped. Any
# other answer, a name that does not exist, a refused connection and a bad certificate are final.
soluco() {
  case "$CODIGO" in
    429 | 502 | 503 | 504) MOTIVO="$CODIGO"; return 0 ;;
    [45]??) return 1 ;;
  esac
  if command -v curl >/dev/null 2>&1; then
    MOTIVO="curl $RC"
    case "$RC" in
      28) MOTIVO=timeout ;;
      16 | 18 | 52 | 55 | 56 | 92) ;;
      35) grep -qiE 'reset|SYSCALL|EOF|closed' "$TMP/erro" ;;
      *) return 1 ;;
    esac
    return $?
  fi
  MOTIVO=timeout
  case "$RC" in 124 | 143) return 0 ;; esac
  if grep -qiE 'refused|resolve|bad address|certificate' "$TMP/erro"; then return 1; fi
  if grep -qi 'timed out' "$TMP/erro"; then return 0; fi
  MOTIVO="wget $RC"
  grep -qiE 'reset by peer|closed|No data received|Read error|Broken pipe|error getting response' "$TMP/erro"
}

# The wait the last answer asked for in Retry-After (seconds or a date), in seconds; 0 without one, and with the wget of
# BusyBox, which does not show the headers of an error.
espera_pedida() {
  awk -v agora="$(date +%s)" '
    { sub(/\r$/, "") }
    /^[ \t]*HTTP\// { v = "" }
    tolower($0) ~ /^[ \t]*retry-after:/ { v = $0; sub(/^[^:]*:[ \t]*/, "", v); sub(/[ \t]+$/, "", v) }
    END {
      s = 0
      n = split(v, p, /[ :]+/)
      m = n == 8 ? index("JanFebMarAprMayJunJulAugSepOctNovDec", p[3]) : 0
      if (v ~ /^[0-9]+$/) s = v + 0
      else if (m) {
        m = (m + 2) / 3; a = p[4] + 0
        if (m <= 2) { a--; m += 12 }
        s = (365 * a + int(a / 4) - int(a / 100) + int(a / 400) + int((153 * (m - 3) + 2) / 5) + p[2] - 719469) * 86400 + p[5] * 3600 + p[6] * 60 + p[7] - agora
      }
      print (s < 0 ? 0 : s > 9999 ? 9999 : s)
    }' "$TMP/respostas"
}

# Downloads $1 into $2, and asks again, at most twice, only after a hiccup of the server. Limits: 30 s for a try and 60 s
# for all of them; with "grande" (Node.js and the package), 30 minutes, and a download that stops for 30 s ends before.
# Nothing of a failed try is kept. Returns non-zero when the download fails, with SEM_RESPOSTA set when the server did
# not answer; baixar stops with a message instead.
buscar() {
  case "$1" in https://*) ;; *) falha "Só baixo por https: $1" "Only https downloads: $1" ;; esac
  CADA=30 TOTAL=60 SEM_RESPOSTA=""
  if [ "${3:-}" = grande ]; then CADA=1800 TOTAL=1800; fi
  FIM=$(($(date +%s) + TOTAL))
  for PAUSA in 1 2 ""; do
    SOBRA=$((FIM - $(date +%s)))
    if [ "$SOBRA" -lt 1 ]; then SOBRA=1; elif [ "$SOBRA" -gt "$CADA" ]; then SOBRA=$CADA; fi
    if pedir "$1" "$2" "$SOBRA"; then return 0; fi
    rm -f "$2"
    if ! soluco; then cat "$TMP/erro" >&2; return 1; fi
    ESPERA="$(espera_pedida)"
    # A server that asks for more than 10 s is not asked again now.
    if [ -z "$PAUSA" ] || [ "$ESPERA" -gt 10 ]; then break; fi
    if [ "$ESPERA" -lt "$PAUSA" ]; then ESPERA=$PAUSA; fi
    if [ $(($(date +%s) + ESPERA)) -ge "$FIM" ]; then break; fi
    sleep "$ESPERA"
  done
  SEM_RESPOSTA="$MOTIVO"
  return 1
}
baixar() {
  buscar "$@" && return 0
  if [ -n "$SEM_RESPOSTA" ]; then falha "O servidor não respondeu ($SEM_RESPOSTA): $1. Basta tentar de novo mais tarde." "The server did not answer ($SEM_RESPOSTA): $1. Trying again later is enough."; fi
  falha "Não consegui baixar $1." "Could not download $1."
}

sha256de() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

# Its own Node is kept while its version (v24.1.0) is the one in the SHASUMS256.txt line of latest-v24.x.
node_em_dia() {
  NOME="${2##* }"; NOME="${NOME#node-}"
  case "$1" in v[0-9]*) ;; *) return 1 ;; esac
  [ "$1" = "${NOME%%-*}" ]
}
# The version names the folder: x.y.z only and, when the package came from app.json, the version it announced.
versao_valida() {
  case "$1" in "" | *[!0-9.]*) return 1 ;; esac
  printf '%s\n' "$1" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || return 1
  [ -z "$2" ] || [ "$1" = "$2" ]
}

printf '\n'
diga "Specialist Agent: instalando na sua pasta de usuário (sem sudo)." "Specialist Agent: installing into your user folder (no sudo)."

case "$(uname -s)" in
  Darwin) SO=darwin ;;
  Linux) SO=linux ;;
  *) falha "Este instalador é para Mac e Linux. No Windows, use o comando do PowerShell no site." "This installer is for Mac and Linux. On Windows, use the PowerShell command on the website." ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) ARQ=x64 ;;
  arm64 | aarch64) ARQ=arm64 ;;
  *) falha "Processador não suportado: $(uname -m)." "Unsupported processor: $(uname -m)." ;;
esac
command -v tar >/dev/null 2>&1 || falha "Preciso do tar." "tar is needed."

# Node.js: always its own, the official one from nodejs.org in a folder for the agent only. The Node of the computer is
# not used: it can move or go away (an uninstall, a version manager) and break the shortcuts, which keep its path.
# Its own Node stays while its version is the current latest-v24.x; if nodejs.org does not answer, the current one stays.
# The one exception is Linux with musl (Alpine): the official Node is glibc and does not run there, so the system one is used.
NODE=""
if [ "$SO" = linux ] && { [ -f /etc/alpine-release ] || (ldd --version 2>&1 || true) | grep -qi musl; }; then
  MAIOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [ "$MAIOR" -ge 20 ] 2>/dev/null; then NODE="$(command -v node)"; else
    falha "Este Linux usa musl (Alpine): o Node.js oficial não roda aqui. Instale o Node 20 ou mais novo (apk add nodejs) e rode este comando de novo." "This Linux uses musl (Alpine): the official Node.js does not run here. Install Node 20 or newer (apk add nodejs) and run this command again."
  fi
fi
if [ -z "$NODE" ]; then
  # Its own Node only counts if it really runs (an interrupted extraction leaves the file truncated).
  ATUAL=""
  if [ -x "$RAIZ/node/bin/node" ]; then ATUAL="$("$RAIZ/node/bin/node" -v 2>/dev/null || true)"; fi
  BASE="https://nodejs.org/dist/latest-v24.x"
  LINHA=""
  if [ -n "$ATUAL" ]; then
    if buscar "$BASE/SHASUMS256.txt" "$TMP/SHASUMS256.txt" 2>/dev/null; then LINHA="$(grep -E " node-v[0-9.]+-$SO-$ARQ\.tar\.gz\$" "$TMP/SHASUMS256.txt" | head -n 1)"; fi
  else
    baixar "$BASE/SHASUMS256.txt" "$TMP/SHASUMS256.txt"
    LINHA="$(grep -E " node-v[0-9.]+-$SO-$ARQ\.tar\.gz\$" "$TMP/SHASUMS256.txt" | head -n 1)"
  fi
  if [ -n "$ATUAL" ] && { [ -z "$LINHA" ] || node_em_dia "$ATUAL" "$LINHA"; }; then
    NODE="$RAIZ/node/bin/node"
  else
    [ -n "$LINHA" ] || falha "Não achei o Node.js para este computador." "Could not find Node.js for this computer."
    diga "Baixando o Node.js oficial (nodejs.org)..." "Downloading the official Node.js (nodejs.org)..."
    HASH="${LINHA%% *}"
    ARQUIVO="${LINHA##* }"
    baixar "$BASE/$ARQUIVO" "$TMP/$ARQUIVO" grande
    [ "$(sha256de "$TMP/$ARQUIVO")" = "$HASH" ] || falha "O Node.js baixado não confere com o publicado. Nada foi instalado." "The downloaded Node.js does not match the published checksum. Nothing was installed."
    mkdir -p "$NOVO_NODE"
    tar -xzf "$TMP/$ARQUIVO" -C "$NOVO_NODE" --strip-components=1 || falha "Não consegui extrair o Node.js (disco cheio?). Nada foi instalado." "Could not extract Node.js (disk full?). Nothing was installed."
    "$NOVO_NODE/bin/node" -v >/dev/null 2>&1 || falha "O Node.js baixado não roda neste computador. Nada foi instalado." "The downloaded Node.js does not run on this computer. Nothing was installed."
    # The agent runs on this Node: it stops before the swap.
    if [ -f "$RAIZ/agent/start.mjs" ]; then "$NOVO_NODE/bin/node" "$RAIZ/agent/start.mjs" agent stop >/dev/null 2>&1 || true; fi
    # Swap by rename: the old folder goes away at once (never half done) and comes back if the new one does not go in.
    if [ -e "$RAIZ/node" ]; then mv "$RAIZ/node" "$VELHO_NODE" || falha "Não consegui trocar o Node.js. Nada foi alterado." "Could not replace Node.js. Nothing was changed."; fi
    mv "$NOVO_NODE" "$RAIZ/node" || falha "Não consegui instalar o Node.js. Nada foi alterado." "Could not install Node.js. Nothing was changed."
    rm -rf "$VELHO_NODE"
    NODE="$RAIZ/node/bin/node"
  fi
fi
"$NODE" -v >/dev/null 2>&1 || falha "O Node.js em $NODE não roda. Apague a pasta $RAIZ/node e tente de novo." "The Node.js at $NODE does not run. Delete the $RAIZ/node folder and try again."

# The agent package: from the GitHub Releases, checked against the site's sha256 (both come from this repository:
# the hash catches a broken or swapped download, not a compromised repository).
# Package URL rule (same as isPackageUrl in apps/manager/src/agent/agent-package.ts): Howlks/specialist-gerenciador
# or HerbertJulio/specialist-agent (owner transition). Never Howlks/specialist-agent, which is another repository.
VERSAO_APP=""
if [ -n "${SA_PACKAGE:-}" ]; then
  PACOTE="$SA_PACKAGE"
else
  diga "Baixando o agente..." "Downloading the agent..."
  baixar "$SITE/app.json" "$TMP/app.json"
  INFO="$("$NODE" -e '
    const a = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).app || {}
    const g = a.agent || {}
    const ok = /^\d+\.\d+\.\d+$/.test(a.version || "") &&
      /^https:\/\/github\.com\/(?:Howlks\/specialist-gerenciador|HerbertJulio\/specialist-agent)\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/.test(g.url || "") &&
      /^[0-9a-f]{64}$/.test(g.sha256 || "")
    if (!ok) process.exit(1)
    console.log(g.url + " " + g.sha256 + " " + a.version)
  ' "$TMP/app.json")" || falha "O site ainda não publicou o pacote do agente. Tente de novo em alguns minutos." "The website has not published the agent package yet. Try again in a few minutes."
  URL="${INFO%% *}"
  RESTO="${INFO#* }"
  SHA="${RESTO%% *}"
  VERSAO_APP="${RESTO##* }"
  baixar "$URL" "$TMP/pacote.tgz" grande
  [ "$(sha256de "$TMP/pacote.tgz")" = "$SHA" ] || falha "O pacote baixado não confere com o publicado. O agente não foi instalado." "The downloaded package does not match the published checksum. The agent was not installed."
  PACOTE="$TMP/pacote.tgz"
fi

mkdir -p "$TMP/pkg"
tar -xzf "$PACOTE" -C "$TMP/pkg" || falha "Não consegui abrir o pacote do agente." "Could not open the agent package."
VERSAO="$("$NODE" -p 'require(process.argv[1]).version' "$TMP/pkg/package/package.json")" || falha "Não consegui ler a versão do pacote do agente." "Could not read the version of the agent package."
versao_valida "$VERSAO" "$VERSAO_APP" || falha "O pacote não tem uma versão válida." "The package does not have a valid version."
DESTINO="$RAIZ/agent/versions/$VERSAO"
mkdir -p "$RAIZ/agent/versions"
# Prepares alongside, stops the agent (it reads dist, interface and catalog from the folder) and only then swaps: the next open starts the new one.
mv "$TMP/pkg/package" "$NOVO_PKG" || falha "Não consegui copiar o pacote do agente (disco cheio?). Nada foi alterado." "Could not copy the agent package (disk full?). Nothing was changed."
if [ -f "$RAIZ/agent/start.mjs" ]; then "$NODE" "$RAIZ/agent/start.mjs" agent stop >/dev/null 2>&1 || true; fi
# The version in use moves out by rename and is only deleted after the new one is in; if the new one does not go in, the old one comes back.
if [ -e "$DESTINO" ]; then mv "$DESTINO" "$VELHO_PKG" || falha "Não consegui trocar a versão instalada. Nada foi alterado." "Could not replace the installed version. Nothing was changed."; fi
mv "$NOVO_PKG" "$DESTINO" || falha "Não consegui trocar a versão instalada. Nada foi alterado." "Could not replace the installed version. Nothing was changed."
rm -rf "$VELHO_PKG"

set -- agent setup
if [ -n "${SA_NO_START:-}" ]; then set -- "$@" --no-autostart; fi
"$NODE" "$DESTINO/dist/specialist-agent.mjs" "$@" || falha "Não consegui criar os atalhos." "Could not create the shortcuts."

if [ -n "${SA_NO_OPEN:-}" ]; then
  "$NODE" "$RAIZ/agent/start.mjs" open --no-window || falha "O agente não ligou. Veja o registro em ~/.specialist-agent/logs/agent.log" "The agent did not start. See ~/.specialist-agent/logs/agent.log"
else
  "$NODE" "$RAIZ/agent/start.mjs" open || falha "O agente não ligou. Veja o registro em ~/.specialist-agent/logs/agent.log" "The agent did not start. See ~/.specialist-agent/logs/agent.log"
fi

case ":$PATH:" in
  *":$HOME/.local/bin:"*) ;;
  *) diga "Para usar o comando specialist-agent no terminal, ponha ~/.local/bin no PATH." "To use the specialist-agent command in a terminal, add ~/.local/bin to your PATH." ;;
esac
printf '\n'
}

instalar "$@"
