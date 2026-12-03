#!/usr/bin/env bash
set -euo pipefail
[[ "$GITHUB_REF" == refs/heads/android-apk && "$GH_REPO" == Divin-kumar/DN_APP_MAIN ]]
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
channel=dn-android-latest
# The API must answer successfully, even for a brand-new channel. A network or
# permission error must never be mistaken for a repository with no releases.
gh api --paginate "repos/$GH_REPO/releases?per_page=100" --jq '.[].tag_name' > "$tmp/tags"
last_version=$(sed -n 's/^dn-android-\([0-9][0-9]*\)$/\1/p' "$tmp/tags" | sort -nr | sed -n '1p')
active=0
has_channel=false
if grep -Fxq "$channel" "$tmp/tags"; then
  has_channel=true
  count=$(gh release view "$channel" --json assets --jq '[.assets[] | select(.name == "update.json")] | length')
  if [[ "$count" == 1 ]]; then
    gh release download "$channel" -p update.json -O "$tmp/active.json"
    active=$(jq -er '.versionCode | numbers' "$tmp/active.json")
  elif [[ "$count" != 0 || -z "$last_version" ]]; then
    echo 'Cannot verify the previous Android release.' >&2; exit 1
  fi
fi
builds=(release)
if [[ "$1" == bootstrap ]]; then
  builds=(baseline release)
  base=$(jq -er '.versionCode' signed-release/baseline/update.json)
  next=$(jq -er '.versionCode' signed-release/release/update.json)
  [[ "$next" -eq "$((base + 1))" ]]
  if [[ "$active" != 0 && "$active" != "$base" && "$active" != "$next" ]]; then
    echo 'Another baseline already owns this channel.' >&2; exit 1
  fi
fi
for kind in "${builds[@]}"; do
  out="signed-release/$kind"
  manifest="$out/update.json"
  code=$(jq -er '.versionCode | numbers' "$manifest")
  tag=dn-android-$code
  cert=$(jq -er '.certSha256' "$manifest")
  version=$(jq -er '.versionName' "$manifest")
  [[ "$(jq -er '.appId' "$manifest")" == com.dn.offline.stable && "$cert" =~ ^[a-f0-9]{64}$ ]]
  echo "$(jq -er '.sha256' "$manifest")  $out/DN.apk" | sha256sum -c -
  [[ "$(stat -c %s "$out/DN.apk")" == "$(jq -er '.size' "$manifest")" ]]
  if [[ -n "$last_version" ]]; then
    gh release download "dn-android-$last_version" -p update.json -O "$tmp/last.json" --clobber
    jq -e --arg cert "$cert" '.appId == "com.dn.offline.stable" and .certSha256 == $cert' "$tmp/last.json" >/dev/null
  fi
  if [[ "$active" -gt 0 ]]; then
    jq -e --arg cert "$cert" '.appId == "com.dn.offline.stable" and .certSha256 == $cert' "$tmp/active.json" >/dev/null
  fi
  if grep -Fxq "$tag" "$tmp/tags"; then
    [[ "$(gh api "repos/$GH_REPO/git/ref/tags/$tag" --jq '.object.sha')" == "$GITHUB_SHA" ]]
  else
    [[ "$code" -gt "${last_version:-0}" && "$code" -gt "$active" ]]
    gh release create "$tag" "$out/DN.apk" "$manifest" --target "$GITHUB_SHA" --latest=false \
      --title "DN Android $version" --notes "Signed offline Android build from $GITHUB_SHA."
  fi
  gh release download "$tag" -p DN.apk -O "$tmp/remote.apk" --clobber
  gh release download "$tag" -p update.json -O "$tmp/remote.json" --clobber
  cmp "$out/DN.apk" "$tmp/remote.apk"
  cmp "$manifest" "$tmp/remote.json"
  if [[ "$active" == "$code" ]]; then
    cmp "$manifest" "$tmp/active.json"
    continue
  fi
  if [[ "${last_version:-0}" -gt "$code" || "$active" -gt "$code" ]]; then
    # The update tag can exist before its channel upload. Skip only this same
    # run's already-verified baseline; never move a channel backwards.
    [[ "$kind" == baseline && "$last_version" == "$next" && ( "$active" == 0 || "$active" == "$next" ) ]]
    continue
  fi
  if [[ "$has_channel" == true && "$active" == 0 ]]; then
    gh release upload "$channel" "$manifest"
  elif [[ "$has_channel" == true ]]; then
    if ! gh release upload "$channel" "$manifest" --clobber; then
      # A failed clobber can remove the old asset. Restore the last verified
      # manifest only if GitHub confirms the channel has no update.json.
      if [[ "$(gh release view "$channel" --json assets --jq '[.assets[] | select(.name == "update.json")] | length')" == 0 ]]; then
        mkdir -p "$tmp/recover"
        cp "$tmp/active.json" "$tmp/recover/update.json"
        gh release upload "$channel" "$tmp/recover/update.json"
      fi
      exit 1
    fi
  else
    gh release create "$channel" "$manifest" --target "$GITHUB_SHA" --latest=false \
      --title 'DN Android update channel' --notes 'Stable Android update manifest.'
    has_channel=true
  fi
  gh release download "$channel" -p update.json -O "$tmp/active.json" --clobber
  cmp "$manifest" "$tmp/active.json"
  active=$code
  last_version=$code
done
# Check the publicly readable endpoint used by the app independently of GH_TOKEN.
url="https://github.com/$GH_REPO/releases/download/$channel/update.json"
curl --fail --silent --show-error --location --retry 4 --retry-all-errors \
  "$url?verify=$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" -o "$tmp/public.json"
cmp signed-release/release/update.json "$tmp/public.json"
