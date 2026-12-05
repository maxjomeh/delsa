#!/usr/bin/env bash
set -euo pipefail

: "${VERCEL_TOKEN:?Set the cima-production deployment secret}"
: "${VERCEL_ORG_ID:?Set the Delsa Vercel owner ID}"
: "${VERCEL_PROJECT_ID:?Set the Delsa Vercel project ID}"

release_mode=${CIMA_RELEASE_MODE:-reuse-only}
case "$release_mode" in
  reuse-only|allow-build) ;;
  *) echo 'Invalid CIMA_RELEASE_MODE.' >&2; exit 1 ;;
esac
if [[ -z "${CIMA_EXISTING_DEPLOYMENT_ID:-}" && "$release_mode" == reuse-only ]]; then
  echo 'Reuse-only release requires CIMA_EXISTING_DEPLOYMENT_ID. No build was requested.' >&2
  exit 1
fi

response_dir=$(mktemp -d)
trap 'rm -rf "$response_dir"' EXIT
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
if ! jq -e '.autoAssignCustomDomains == false' <<<"$project" >/dev/null; then
  echo 'Automatic production domain assignment must be disabled before staging.' >&2
  exit 1
fi

if [[ -n "${CIMA_EXISTING_DEPLOYMENT_ID:-}" ]]; then
  deployment_id="$CIMA_EXISTING_DEPLOYMENT_ID"
  [[ "$deployment_id" =~ ^dpl_[a-zA-Z0-9]+$ ]]
  printf 'Inspecting existing deployment %s; no new build requested.\n' "$deployment_id"
else
  payload=$(jq -n --arg project "$VERCEL_PROJECT_ID" --arg sha "$GITHUB_SHA" \
    --arg ref "${GITHUB_REF#refs/heads/}" '
    {name:"delsa",project:$project,target:"production",autoAssignCustomDomains:false,
     gitSource:{type:"github",repoId:1300139023,ref:$ref,sha:$sha},
     meta:{cimaReleaseSha:$sha}}')
  status=$(curl --silent --show-error --max-time 30 --output "$response_dir/create.json" \
    --write-out '%{http_code}' -H "Authorization: Bearer $VERCEL_TOKEN" \
    -H 'Content-Type: application/json' --data "$payload" \
    "https://api.vercel.com/v13/deployments?teamId=$VERCEL_ORG_ID")
  if [[ "$status" != 2* ]]; then
    printf 'Vercel rejected the staged deployment request (HTTP %s).\n' "$status" >&2
    jq -r '.error.code // "unknown" | select(type == "string" and test("^[A-Za-z0-9_]+$"))' "$response_dir/create.json" >&2
    exit 1
  fi
  deployment_id=$(jq -er .id "$response_dir/create.json")
  [[ "$deployment_id" =~ ^dpl_[a-zA-Z0-9]+$ ]]
  printf 'Vercel accepted staged deployment %s.\n' "$deployment_id"
fi

for attempt in {1..60}; do
  deployment=$(vercel_api "v13/deployments/$deployment_id")
  state=$(jq -er .readyState <<<"$deployment")
  case "$state" in
    READY) break ;;
    ERROR|CANCELED)
      printf 'Vercel deployment %s ended in %s.\n' "$deployment_id" "$state" >&2
      exit 1
      ;;
  esac
  sleep 10
done

deployment_host=$(jq -er --arg sha "$GITHUB_SHA" --arg project "$VERCEL_PROJECT_ID" --arg id "$deployment_id" '
  select(.id == $id and .projectId == $project and .name == "delsa" and .target == "production"
    and .readyState == "READY" and .meta.githubCommitSha == $sha
    and .meta.githubOrg == "maxjomeh" and .meta.githubRepo == "delsa"
    and (.meta.githubCommitRef == "main" or .meta.githubCommitRef == "stabilize/cima-phase-1"))
  | .url' <<<"$deployment")
[[ "$deployment_host" =~ ^[a-z0-9-]+\.vercel\.app$ ]]
deployment_url="https://$deployment_host"
verify_staged_aliases() {
  aliases=$(vercel_api "v2/deployments/$deployment_id/aliases")
  if ! jq -e '
    (.aliases | type == "array") and
    all(.aliases[];
      .redirect == null and (
        .alias == "delsa-git-main-maxjomehs-projects.vercel.app" or
        .alias == "delsa-git-stabilize-cima-phase-1-maxjomehs-projects.vercel.app"
      )
    )
  ' <<<"$aliases" >/dev/null; then
    echo 'The staged deployment has an unexpected alias. Stop and inspect Vercel.' >&2
    exit 1
  fi
}
verify_staged_aliases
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
share_token=''
patch_stage_access() {
  curl --fail --silent --show-error --max-time 20 -X PATCH \
    -H "Authorization: Bearer $VERCEL_TOKEN" -H 'Content-Type: application/json' \
    --data "$1" "https://api.vercel.com/aliases/$deployment_id/protection-bypass?teamId=$VERCEL_ORG_ID"
}

revoke_stage_access() {
  if [[ -n "$share_token" ]]; then
    patch_stage_access "$(jq -cn --arg secret "$share_token" \
      '{revoke:{secret:$secret,regenerate:false}}')" >/dev/null || return 1
    share_token=''
  fi
}
cleanup() {
  revoke_stage_access || echo 'Could not revoke the staging link. Its five-minute expiry still applies.' >&2
  rm -rf "$response_dir"
}
trap cleanup EXIT

if [[ -n "${VERCEL_PROTECTION_BYPASS:-}" ]]; then
  staged_headers=(-H "x-vercel-protection-bypass: $VERCEL_PROTECTION_BYPASS")
else
  access=$(patch_stage_access '{"ttl":300}') || {
    echo 'Vercel denied temporary access to the staged deployment.' >&2
    exit 1
  }
  share_token=$(jq -er '
    [ .protectionBypass | to_entries[]
      | select(.value.scope == "shareable-link")
      | select((.value.expires - (.value.createdAt / 1000)) > 0
          and (.value.expires - (.value.createdAt / 1000)) <= 301) | .key ]
    | if length == 1 then .[0] else error("Expected one time-limited staging link") end
  ' <<<"$access")
  [[ "$share_token" =~ ^[A-Za-z0-9_-]+$ ]]
  printf '::add-mask::%s\n' "$share_token"
  staged_headers=(--get --data-urlencode "x-vercel-protection-bypass=$share_token")
fi

if ! smoke "$deployment_url" "${staged_headers[@]}"; then
  echo 'Staged deployment smoke checks failed.' >&2
  exit 1
fi
revoke_stage_access
verify_head

printf 'Staged build passed smoke tests for %s. Production aliases were not changed.\n' "$GITHUB_SHA" >>"$GITHUB_STEP_SUMMARY"

if [[ -z "${CIMA_PROMOTION_SHA:-}" || "$CIMA_PROMOTION_SHA" != "$GITHUB_SHA" ]]; then
  exit 0
fi

verify_head
verify_staged_aliases
status=$(curl --silent --show-error --max-time 30 --output "$response_dir/promote.json" \
  --write-out '%{http_code}' -X POST -H "Authorization: Bearer $VERCEL_TOKEN" \
  "https://api.vercel.com/v10/projects/$VERCEL_PROJECT_ID/promote/$deployment_id?teamId=$VERCEL_ORG_ID")
if [[ "$status" != 2* ]]; then
  printf 'Vercel rejected promotion of %s (HTTP %s).\n' "$deployment_id" "$status" >&2
  jq -r '.error.code // "unknown" | select(type == "string" and test("^[A-Za-z0-9_]+$"))' "$response_dir/promote.json" >&2
  exit 1
fi

printf 'Vercel accepted promotion of %s. Verifying live production.\n' "$deployment_id"
for attempt in {1..18}; do
  if vercel_api "v4/aliases/www.delsaai.ir" |
      jq -e --arg id "$deployment_id" '.deploymentId == $id' >/dev/null &&
      smoke 'https://www.delsaai.ir'; then
    printf 'Verified production serves deployment %s at commit %s.\n' "$deployment_id" "$GITHUB_SHA" >> "$GITHUB_STEP_SUMMARY"
    exit 0
  fi
  sleep 10
done

printf 'Promotion was accepted for %s but live verification did not pass. Inspect the active deployment.\n' "$deployment_id" >&2
exit 1
