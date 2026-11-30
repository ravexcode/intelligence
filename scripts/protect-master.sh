#!/usr/bin/env bash
# Applies .github/branch-protection.json to `master`.
# Private repos need GitHub Pro / Team (the API answers 403 on the Free plan).
#   ./scripts/protect-master.sh [owner/repo]
set -euo pipefail
repo="${1:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
here="$(cd "$(dirname "$0")/.." && pwd)"
gh api -X PUT "repos/${repo}/branches/master/protection" \
  --input "${here}/.github/branch-protection.json" >/dev/null
echo "master protected on ${repo}:"
gh api "repos/${repo}/branches/master/protection" \
  --jq '{checks: .required_status_checks.contexts, reviews: .required_pull_request_reviews.required_approving_review_count, admins: .enforce_admins.enabled, linear: .required_linear_history.enabled}'
