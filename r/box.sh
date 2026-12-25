#!/bin/bash
# In a clean container as a normal user. $1: case
export NO_COLOR=1
run() { echo; echo "\$ $*"; bash -lc "$*" 2>&1 | head -${N:-40} | cut -c1-230 | sed 's/^/   | /'; echo "   -> exit ${PIPESTATUS[0]}"; }
echo "case $1 user $(id -un) home $HOME node: $(command -v node) $(node -v 2>&1 | head -1) git: $(command -v git) curl: $(command -v curl)"
case "$1" in
 full)
  run 'curl -fsSL https://specialistagent.com.br/install.sh | sh'
  run 'ls -la ~ ~/.local/bin ~/.specialist-agent; cat ~/.profile ~/.bashrc | grep -n -i specialist'
  run 'command -v specialist-agent; specialist-agent version'
  run 'specialist-agent agent status'
  run 'specialist-agent catalog voice'
  run 'specialist-agent install humanizer --yes'
  run 'specialist-agent install microsoft-learn --yes'
  mkdir -p ~/.cursor
  run 'specialist-agent install microsoft-learn --ai cursor --yes; cat ~/.cursor/mcp.json'
  run 'specialist-agent install humanizer --ai cursor --yes; ls ~/.agents/skills'
  run 'curl -fsSL https://specialistagent.com.br/install.sh | sh'
  run 'specialist-agent agent uninstall'
  run 'find ~ -newer /etc/hostname | grep -v "/.npm/" | head -40; command -v specialist-agent' ;;
 nonet)
  run 'npx -y specialist-agent open'
  run 'sh /r/install.sh' ;;
 proxy)
  export https_proxy=http://127.0.0.1:8899 http_proxy=http://127.0.0.1:8899 HTTPS_PROXY=http://127.0.0.1:8899
  run 'sh /r/install.sh; ls -la ~/.specialist-agent 2>&1'
  run 'curl -fsSL https://specialistagent.com.br/install.sh | sh' ;;
 node)
  run 'npx -y specialist-agent version'
  run 'npx -y specialist-agent open' 
  run 'npx -y specialist-agent catalog voice'
  run 'npx -y specialist-agent install humanizer --yes'
  run 'npx -y specialist-agent install frontend-design --yes'
  mkdir -p ~/.codex
  run 'npx -y specialist-agent install humanizer --ai codex --yes; ls -R ~/.agents 2>/dev/null | head' ;;
esac