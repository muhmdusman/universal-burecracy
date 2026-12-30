#!/usr/bin/env bash
# Blocks commits that stage secrets, .env files, or files larger than 5 MB.
set -euo pipefail
fail=0
while IFS= read -r -d '' f; do
  [ -f "$f" ] || continue
  size=$(wc -c < "$f")
  if [ "$size" -gt 5242880 ]; then echo "BLOCK: $f is $((size/1024/1024)) MB (> 5 MB)"; fail=1; fi
  case "$f" in
    *.env|.env|.env.*|*/.env|*/.env.*) [[ "$f" == *.env.example ]] || { echo "BLOCK: env file $f"; fail=1; } ;;
    *.pem|*.key) echo "BLOCK: key file $f"; fail=1 ;;
  esac
done < <(git diff --cached --name-only -z --diff-filter=ACM)
if git diff --cached -U0 --diff-filter=ACM | grep -E '^\+' | grep -nE '(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|sk-[A-Za-z0-9]{32,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN (RSA|EC|OPENSSH|PRIVATE) KEY-----)' ; then
  echo "BLOCK: possible secret in staged diff"; fail=1
fi
[ "$fail" -eq 0 ] && echo "precommit-check: OK ($(git diff --cached --name-only | wc -l) files staged)"
exit $fail
