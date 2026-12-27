#!/bin/sh
# Make sure .env can run a model-backed resolve: one provider key with API auth.
# If none is set, ask for it on the terminal and save it in .env. The key is read
# from the terminal, never from standard input, so a piped ticket is left alone.
# The key is never printed, and never passed on a command line.
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
env_file="$root/.env"
umask 077

unwritable() {
  echo "Cannot write $1 in $root. Check the folder's permissions and free disk space." >&2
  exit 1
}
if [ ! -e "$env_file" ]; then
  [ -r "$root/.env.example" ] || { echo "Missing .env.example. Run from a complete checkout of the repository." >&2; exit 1; }
  cp "$root/.env.example" "$env_file" 2>/dev/null || unwritable .env
  echo "Created .env from .env.example."
fi
mkdir -p "$root/out" 2>/dev/null || unwritable out/

# Last assignment wins, as in the CLI's .env loader. Trim spaces and one pair of quotes.
value() {
  sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" "$env_file" | tail -n 1 |
    sed -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"
}

# A shell variable overrides .env, as it does for the CLI.
setting() {
  eval "shell=\${$1-}"
  if [ -n "$shell" ]; then printf '%s' "$shell"; else value "$1"; fi
}

# Usable means: a nonblank key, and auth left at its default or set to api.
usable() {
  [ -n "$(setting "$1_API_KEY")" ] || return 1
  auth=$(setting "$1_AUTH")
  [ -z "$auth" ] || [ "$auth" = api ]
}

if usable OPENAI; then
  [ "${AYBI_QUIET_READY:-}" = 1 ] || echo "Ready: OPENAI_API_KEY is set (GPT-6 Luna)."
  exit 0
fi
if usable ANTHROPIC; then
  [ "${AYBI_QUIET_READY:-}" = 1 ] || echo "Ready: ANTHROPIC_API_KEY is set (Claude Sonnet 5.6)."
  exit 0
fi

for provider in OPENAI ANTHROPIC; do
  if [ -n "$(setting "${provider}_API_KEY")" ]; then
    echo "${provider}_API_KEY is set, but ${provider}_AUTH is '$(setting "${provider}_AUTH")'. Set ${provider}_AUTH=api in .env." >&2
    exit 1
  fi
done

# With --key-from-stdin the key is the first line of standard input and nothing is
# asked. It exists so the save step can be tested and scripted without a terminal.
if [ "${1-}" = --key-from-stdin ]; then
  IFS= read -r key || [ -n "${key-}" ] || key=
else
  if ! (exec </dev/tty) 2>/dev/null; then
    echo "No API key found. Set OPENAI_API_KEY (or ANTHROPIC_API_KEY) in .env, then rerun." >&2
    exit 1
  fi
  printf 'No API key found in .env.\nPaste your OpenAI API key (or an Anthropic key, starting sk-ant-) and press Enter.\nInput is hidden: ' >/dev/tty
  saved=$(stty -g </dev/tty 2>/dev/null || true)
  trap '[ -z "$saved" ] || stty "$saved" </dev/tty 2>/dev/null || true' EXIT INT TERM
  stty -echo </dev/tty 2>/dev/null || true
  IFS= read -r key </dev/tty || key=
  [ -z "$saved" ] || stty "$saved" </dev/tty 2>/dev/null || true
  printf '\n' >/dev/tty
fi

key=$(printf '%s' "$key" | tr -d '[:space:]')
if [ -z "$key" ]; then
  echo "No key entered. Nothing was saved." >&2
  exit 1
fi
case "$key" in
  sk-ant-*) provider=ANTHROPIC ;;
  *) provider=OPENAI ;;
esac

# Rewrite the key and auth lines in place, or append them. The key travels in the
# environment of awk only, not in its arguments.
tmp=$(mktemp "$root/.env.XXXXXX" 2>/dev/null) || unwritable .env
KEY_VALUE=$key awk -v name="${provider}_API_KEY" -v auth="${provider}_AUTH" '
  $0 ~ "^[[:space:]]*" name "[[:space:]]*=" { if (!k) print name "=" ENVIRON["KEY_VALUE"]; k = 1; next }
  $0 ~ "^[[:space:]]*" auth "[[:space:]]*=" { if (!a) print auth "=api"; a = 1; next }
  { print }
  END { if (!k) print name "=" ENVIRON["KEY_VALUE"]; if (!a) print auth "=api" }
' "$env_file" >"$tmp"
mv "$tmp" "$env_file"
echo "Saved ${provider}_API_KEY to .env (not shown). It stays on this machine and is ignored by git."
