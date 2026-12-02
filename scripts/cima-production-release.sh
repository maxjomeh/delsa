#!/usr/bin/env bash
set -euo pipefail

: "${VERCEL_TOKEN:?Set the cima-production deployment secret}"
: "${VERCEL_ORG_ID:?Set the Delsa Vercel owner ID}"
: "${VERCEL_PROJECT_ID:?Set the Delsa Vercel project ID}"

source_dir=$(mktemp -d)
response_dir=$(mktemp -d)
trap 'rm -rf "$source_dir" "$response_dir"' EXIT
vercel="$RUNNER_TEMP/cima-vercel/node_modules/.bin/vercel"
production_url=https://www.delsaai.ir
probe=/api/cima-release-verification

verify_head() {
  test "$GITHUB_REPOSITORY" = maxjomeh/delsa
  test "$GITHUB_REF" = refs/heads/stabilize/cima-phase-1
  test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
  test "$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/stabilize/cima-phase-1" --jq .object.sha)" = "$GITHUB_SHA"
  git merge-base --is-ancestor "$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq .object.sha)" "$GITHUB_SHA"
}

vercel_api() {
  curl --fail --silent --show-error --max-time 20 \
    -H "Authorization: Bearer $VERCEL_TOKEN" \
    --get --data-urlencode "teamId=$VERCEL_ORG_ID" "https://api.vercel.com/$1"
}

verify_head
if ! project=$(vercel_api "v9/projects/$VERCEL_PROJECT_ID"); then
  echo 'The release token could not read the Delsa project in its configured Vercel team.' >&2
  exit 1
fi
jq -e --arg id "$VERCEL_PROJECT_ID" --arg org "$VERCEL_ORG_ID" \
  '.id == $id and .accountId == $org and .name == "delsa"' <<<"$project" >/dev/null
if ! user_status=$(curl --silent --show-error --max-time 20 --output /dev/null --write-out '%{http_code}' \
  -H "Authorization: Bearer $VERCEL_TOKEN" "https://api.vercel.com/v2/user"); then
  echo 'Could not reach the Vercel identity endpoint.' >&2
  exit 1
fi
printf 'Vercel project access: passed. Vercel user lookup: HTTP %s.\n' "$user_status"
if [[ "$user_status" != 200 ]]; then
  echo 'The token can read the team project but Vercel cannot resolve its user identity.' >&2
  exit 1
fi
git archive "$GITHUB_SHA" | tar -x -C "$source_dir"
mkdir -p "$source_dir/.vercel" "$source_dir/app$probe"
jq -n --arg org "$VERCEL_ORG_ID" --arg project "$VERCEL_PROJECT_ID" \
  '{orgId: $org, projectId: $project}' >"$source_dir/.vercel/project.json"

cat >"$source_dir/app$probe/route.js" <<ROUTE
export const dynamic = 'force-dynamic';
export function GET() {
  const mode = (process.env.CIMA_AUTO_MODE || 'off').trim().toLowerCase();
  return Response.json({ sha: '$GITHUB_SHA', autoModeOff: mode === 'off' },
    { headers: { 'Cache-Control': 'no-store' } });
}
ROUTE

deployment_url=$(
  cd "$source_dir"
  "$vercel" deploy --prod --skip-domain --yes --scope maxjomehs-projects --token "$VERCEL_TOKEN" --meta "cimaReleaseSha=$GITHUB_SHA"
)
[[ "$deployment_url" =~ ^https://[a-z0-9-]+\.vercel\.app$ ]]
deployment=$(vercel_api "v13/deployments/${deployment_url#https://}")
deployment_id=$(jq -er --arg sha "$GITHUB_SHA" --arg project "$VERCEL_PROJECT_ID" '
  select(.projectId == $project and .name == "delsa" and .target == "production"
    and .readyState == "READY" and .meta.cimaReleaseSha == $sha and .aliasAssigned == false)
  | .id' <<<"$deployment")
[[ "$deployment_id" =~ ^dpl_[a-zA-Z0-9]+$ ]]
printf 'Staged deployment %s (%s)\n\n' "$deployment_id" "$deployment_url" >> "$GITHUB_STEP_SUMMARY"

smoke() {
  local origin=$1
  shift
  curl --fail --silent --show-error --retry 2 --max-time 20 "$@" "$origin$probe" |
    jq -e --arg sha "$GITHUB_SHA" '.sha == $sha and .autoModeOff == true' >/dev/null || return 1
  curl --fail --silent --show-error --retry 2 --max-time 20 "$@" "$origin/" -o "$response_dir/home" || return 1
  grep -qi '<html' "$response_dir/home" || return 1
  curl --fail --silent --show-error --retry 2 --max-time 20 "$@" "$origin/sitemap.xml" -o "$response_dir/sitemap" || return 1
  grep -q '<urlset' "$response_dir/sitemap" || return 1
  curl --fail --silent --show-error --retry 2 --max-time 20 "$@" "$origin/robots.txt" -o "$response_dir/robots" || return 1
  grep -qi '^User-Agent:' "$response_dir/robots"
}

staged_headers=()
if [[ -n "${VERCEL_PROTECTION_BYPASS:-}" ]]; then
  staged_headers=(-H "x-vercel-protection-bypass: $VERCEL_PROTECTION_BYPASS")
fi
smoke "$deployment_url" "${staged_headers[@]}"
verify_head

if [[ "${CIMA_PROMOTE_APPROVED_BUILD:-false}" != true ]]; then
  printf 'Staging and smoke checks passed. No production alias was changed.\n' >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi

(
  cd "$source_dir"
  "$vercel" promote "$deployment_id" --yes --scope maxjomehs-projects --token "$VERCEL_TOKEN"
)

for attempt in {1..12}; do
  if vercel_api "v13/deployments/${production_url#https://}" |
      jq -e --arg id "$deployment_id" '.id == $id' >/dev/null &&
      smoke "$production_url"; then
    printf 'Verified production alias %s serves %s at %s.\n' \
      "$production_url" "$deployment_id" "$GITHUB_SHA" >>"$GITHUB_STEP_SUMMARY"
    exit 0
  fi
  sleep 10
done

printf 'Production verification failed for %s. Inspect the active deployment before recovery.\n' "$deployment_id" >&2
exit 1
