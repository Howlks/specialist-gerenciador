#!/bin/sh
# Instalador do Specialist Agent para Mac e Linux.
#
#   curl -fsSL https://specialistagent.com.br/instalar.sh | sh
#
# Instala na sua pasta de usuário, sem sudo:
#   - o Node.js oficial do nodejs.org, só se o computador não tiver um Node 20 ou mais novo;
#   - o agente, baixado das Releases do GitHub e conferido pelo sha256 que o site publica;
#   - o app "Specialist Agent" (Aplicativos no Mac, menu de aplicativos no Linux) e o início automático.
# O código é aberto: https://github.com/Howlks/specialist-gerenciador
# Para desinstalar: specialist-agent agente remover
set -eu

SITE="${SA_SITE:-https://specialistagent.com.br}"
RAIZ="$HOME/.specialist-agent"
TMP="$(mktemp -d 2>/dev/null || mktemp -d -t specialist-agent)"
# Pastas de preparo ficam ao lado do destino (mesmo disco): só viram o destino quando estão completas.
NOVO_NODE="$RAIZ/node.novo.$$"
NOVO_PKG="$RAIZ/agente/versoes/.novo.$$"
# A versão e o Node em uso saem do lugar só por renomeação (VELHO_*): se algo parar no meio, o EXIT devolve o que estava.
VELHO_NODE="$RAIZ/node.velho.$$"
VELHO_PKG="$RAIZ/agente/versoes/.velho.$$"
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
# Em sh, depois de um sinal com trap o script segue: por isso INT e TERM saem, e a limpeza fica só no EXIT.
trap limpar EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

case "${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}" in pt*) PT=1 ;; *) PT="" ;; esac
diga() { if [ -n "$PT" ]; then printf '  %s\n' "$1"; else printf '  %s\n' "$2"; fi; }
falha() {
  if [ -n "$PT" ]; then printf '\n  \033[31m%s\033[0m\n\n' "$1" >&2; else printf '\n  \033[31m%s\033[0m\n\n' "$2" >&2; fi
  exit 1
}

baixar() {
  if command -v curl >/dev/null 2>&1; then curl -fsSL --proto '=https' --tlsv1.2 -o "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then wget -q -O "$2" "$1"
  else falha "Preciso do curl ou do wget para baixar." "curl or wget is needed to download."; fi
}

sha256de() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  else shasum -a 256 "$1" | cut -d' ' -f1; fi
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

# Node.js: o do sistema, se for 20 ou mais novo e não estiver numa pasta de gerenciador de versões
# (nvm, fnm, volta, asdf...), que muda de lugar. Senão, o oficial do nodejs.org numa pasta só do agente.
NODE=""
if [ -z "${SA_NODE_PROPRIO:-}" ] && command -v node >/dev/null 2>&1; then
  ONDE="$(command -v node)"
  MAIOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  case "$ONDE" in
    */.nvm/* | */.fnm/* | *fnm_multishells* | */.volta/* | */.asdf/* | */.n/* | */.nodenv/* | */mise/*) ;;
    *) if [ "$MAIOR" -ge 20 ] 2>/dev/null; then NODE="$ONDE"; fi ;;
  esac
fi
# O Node próprio só vale se roda de verdade (uma extração interrompida deixa o arquivo truncado).
if [ -z "$NODE" ] && [ -x "$RAIZ/node/bin/node" ] && "$RAIZ/node/bin/node" -v >/dev/null 2>&1; then NODE="$RAIZ/node/bin/node"; fi
if [ -z "$NODE" ]; then
  # O Node oficial é glibc: não roda no Alpine e em outros Linux com musl.
  if [ "$SO" = linux ] && { [ -f /etc/alpine-release ] || (ldd --version 2>&1 || true) | grep -qi musl; }; then
    falha "Este Linux usa musl (Alpine): o Node.js oficial não roda aqui. Instale o Node 20 ou mais novo (apk add nodejs) e rode este comando de novo." "This Linux uses musl (Alpine): the official Node.js does not run here. Install Node 20 or newer (apk add nodejs) and run this command again."
  fi
  diga "Baixando o Node.js oficial (nodejs.org)..." "Downloading the official Node.js (nodejs.org)..."
  BASE="https://nodejs.org/dist/latest-v24.x"
  baixar "$BASE/SHASUMS256.txt" "$TMP/SHASUMS256.txt"
  LINHA="$(grep -E " node-v[0-9.]+-$SO-$ARQ\.tar\.gz\$" "$TMP/SHASUMS256.txt" | head -n 1)"
  [ -n "$LINHA" ] || falha "Não achei o Node.js para este computador." "Could not find Node.js for this computer."
  HASH="${LINHA%% *}"
  ARQUIVO="${LINHA##* }"
  baixar "$BASE/$ARQUIVO" "$TMP/$ARQUIVO"
  [ "$(sha256de "$TMP/$ARQUIVO")" = "$HASH" ] || falha "O Node.js baixado não confere com o publicado. Nada foi instalado." "The downloaded Node.js does not match the published checksum. Nothing was installed."
  mkdir -p "$NOVO_NODE"
  tar -xzf "$TMP/$ARQUIVO" -C "$NOVO_NODE" --strip-components=1 || falha "Não consegui extrair o Node.js (disco cheio?). Nada foi instalado." "Could not extract Node.js (disk full?). Nothing was installed."
  "$NOVO_NODE/bin/node" -v >/dev/null 2>&1 || falha "O Node.js baixado não roda neste computador. Nada foi instalado." "The downloaded Node.js does not run on this computer. Nothing was installed."
  # Troca por renomeação: a pasta velha sai de uma vez (nunca fica pela metade) e volta se a nova não entrar.
  if [ -e "$RAIZ/node" ]; then mv "$RAIZ/node" "$VELHO_NODE"; fi
  mv "$NOVO_NODE" "$RAIZ/node" || falha "Não consegui instalar o Node.js. Nada foi alterado." "Could not install Node.js. Nothing was changed."
  rm -rf "$VELHO_NODE"
  NODE="$RAIZ/node/bin/node"
fi
"$NODE" -v >/dev/null 2>&1 || falha "O Node.js em $NODE não roda. Apague a pasta $RAIZ/node e tente de novo." "The Node.js at $NODE does not run. Delete the $RAIZ/node folder and try again."

# O pacote do agente: das Releases do GitHub, conferido pelo sha256 do site (duas origens diferentes).
# Package URL rule (same as urlDoPacote in apps/gerenciador/src/agente/pacote.ts): Howlks/specialist-gerenciador
# or HerbertJulio/specialist-agent (owner transition). Never Howlks/specialist-agent, which is another repository.
if [ -n "${SA_PACOTE:-}" ]; then
  PACOTE="$SA_PACOTE"
else
  diga "Baixando o agente..." "Downloading the agent..."
  baixar "$SITE/app.json" "$TMP/app.json"
  INFO="$("$NODE" -e '
    const a = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).app || {}
    const g = a.agente || {}
    const ok = /^\d+\.\d+\.\d+$/.test(a.versao || "") &&
      /^https:\/\/github\.com\/(?:Howlks\/specialist-gerenciador|HerbertJulio\/specialist-agent)\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/.test(g.url || "") &&
      /^[0-9a-f]{64}$/.test(g.sha256 || "")
    if (!ok) process.exit(1)
    console.log(g.url + " " + g.sha256)
  ' "$TMP/app.json")" || falha "O site ainda não publicou o pacote do agente. Tente de novo em alguns minutos." "The website has not published the agent package yet. Try again in a few minutes."
  URL="${INFO%% *}"
  SHA="${INFO##* }"
  baixar "$URL" "$TMP/pacote.tgz"
  [ "$(sha256de "$TMP/pacote.tgz")" = "$SHA" ] || falha "O pacote baixado não confere com o publicado. Nada foi instalado." "The downloaded package does not match the published checksum. Nothing was installed."
  PACOTE="$TMP/pacote.tgz"
fi

mkdir -p "$TMP/pkg"
tar -xzf "$PACOTE" -C "$TMP/pkg"
VERSAO="$("$NODE" -p 'require(process.argv[1]).version' "$TMP/pkg/package/package.json")"
DESTINO="$RAIZ/agente/versoes/$VERSAO"
mkdir -p "$RAIZ/agente/versoes"
# Prepara ao lado, desliga o agente (ele lê dist, interface e catálogo da pasta) e só então troca: o abrir seguinte liga o novo.
mv "$TMP/pkg/package" "$NOVO_PKG"
if [ -f "$RAIZ/agente/iniciar.mjs" ]; then "$NODE" "$RAIZ/agente/iniciar.mjs" agente parar >/dev/null 2>&1 || true; fi
# A versão em uso sai por renomeação e só é apagada depois que a nova entrou; se a nova não entrar, a velha volta.
if [ -e "$DESTINO" ]; then mv "$DESTINO" "$VELHO_PKG"; fi
mv "$NOVO_PKG" "$DESTINO" || falha "Não consegui trocar a versão instalada. Nada foi alterado." "Could not replace the installed version. Nothing was changed."
rm -rf "$VELHO_PKG"

set -- agente configurar
if [ -n "${SA_SEM_INICIO:-}" ]; then set -- "$@" --sem-inicio; fi
"$NODE" "$DESTINO/dist/specialist-agent.mjs" "$@"

if [ -n "${SA_SEM_ABRIR:-}" ]; then
  "$NODE" "$RAIZ/agente/iniciar.mjs" abrir --sem-janela
else
  "$NODE" "$RAIZ/agente/iniciar.mjs" abrir
fi

case ":$PATH:" in
  *":$HOME/.local/bin:"*) ;;
  *) diga "Para usar o comando specialist-agent no terminal, ponha ~/.local/bin no PATH." "To use the specialist-agent command in a terminal, add ~/.local/bin to your PATH." ;;
esac
printf '\n'
