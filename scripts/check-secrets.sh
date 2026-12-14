#!/usr/bin/env bash
# Fails if a private file or something that looks like a key is tracked by git.
# Run before every push: pnpm check:secrets
set -euo pipefail

fail=0

if [ -n "$(git ls-files docs)" ]; then
  echo "ERROR: files under docs/ are tracked. docs/ must stay local." >&2
  fail=1
fi

env_files=$(git ls-files | grep -E '(^|/)\.env' | grep -vE '(^|/)\.env\.example$' || true)
if [ -n "$env_files" ]; then
  echo "ERROR: environment files are tracked:" >&2
  echo "$env_files" >&2
  fail=1
fi

pattern='AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|npg_[A-Za-z0-9]{12,}'
hits=$(git grep -nE "$pattern" -- . ':!scripts/check-secrets.sh' || true)
if [ -n "$hits" ]; then
  echo "ERROR: possible keys found:" >&2
  echo "$hits" >&2
  fail=1
fi

if [ "$fail" -ne 0 ]; then
  exit 1
fi
echo "No tracked secrets or private files found."
