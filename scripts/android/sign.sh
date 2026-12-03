#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${DN_KEYSTORE_B64:?Missing DN Android signing keystore}"
: "${DN_KS_PASSWORD:?Missing DN Android keystore password}"
: "${DN_KEY_ALIAS:?Missing DN Android key alias}"
: "${DN_KEY_PASSWORD:?Missing DN Android key password}"
: "${DN_CERT_SHA256:?Missing pinned DN Android certificate}"
key_dir=$(mktemp -d "$RUNNER_TEMP/dn-signing.XXXXXXXX")
trap 'rm -rf -- "$key_dir"' EXIT
printf '%s' "$DN_KEYSTORE_B64" | base64 --decode > "$key_dir/key.p12"
unset DN_KEYSTORE_B64
expected=$(printf '%s' "$DN_CERT_SHA256" | tr -d ':' | tr '[:upper:]' '[:lower:]')
[[ "$expected" =~ ^[a-f0-9]{64}$ ]]
tools="$ANDROID_HOME/build-tools/35.0.0"
app_id=com.dn.offline.stable
base_code=$((1000 + GITHUB_RUN_NUMBER * 2))
builds=(release)
if [[ "$1" == bootstrap ]]; then builds=(baseline release); fi
for kind in "${builds[@]}"; do
  code=$base_code
  if [[ "$1" == bootstrap && "$kind" == release ]]; then code=$((base_code + 1)); fi
  out="signed-release/$kind"
  mkdir -p "$out"
  "$tools/zipalign" -P 16 -f 4 "unsigned-release/$kind/unsigned.apk" "$key_dir/aligned.apk"
  "$tools/apksigner" sign --ks "$key_dir/key.p12" --ks-key-alias "$DN_KEY_ALIAS" \
    --ks-pass env:DN_KS_PASSWORD --key-pass env:DN_KEY_PASSWORD --v4-signing-enabled false \
    --out "$out/DN.apk" "$key_dir/aligned.apk"
  "$tools/apksigner" verify --print-certs "$out/DN.apk" > "$key_dir/cert.txt"
  cert=$(sed -n 's/^Signer #[0-9]* certificate SHA-256 digest: //p' "$key_dir/cert.txt")
  [[ "$cert" == "$expected" ]]
  if grep -Eqi '^Signer #[0-9]+ certificate DN: .*CN=Android Debug' "$key_dir/cert.txt"; then
    echo 'A debug certificate cannot sign the DN release.' >&2; exit 1
  fi
  "$tools/zipalign" -c -P 16 4 "$out/DN.apk"
  "$tools/aapt" dump badging "$out/DN.apk" > "$key_dir/package.txt"
  head -n 1 "$key_dir/package.txt" | grep -Fq "name='$app_id' versionCode='$code'"
  if grep -q '^application-debuggable' "$key_dir/package.txt"; then echo 'Debuggable release rejected.' >&2; exit 1; fi
  version=$(sed -n "1s/.*versionName='\([^']*\)'.*/\1/p" "$key_dir/package.txt")
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+-android\.$code$ ]]
  hash=$(sha256sum "$out/DN.apk" | cut -d' ' -f1)
  size=$(stat -c %s "$out/DN.apk")
  url="https://github.com/Divin-kumar/DN_APP_MAIN/releases/download/dn-android-$code/DN.apk"
  jq -n --arg appId "$app_id" --arg versionName "$version" --argjson versionCode "$code" \
    --arg sha256 "$hash" --argjson size "$size" --arg certSha256 "$cert" --arg url "$url" \
    '{appId:$appId,versionName:$versionName,versionCode:$versionCode,sha256:$sha256,size:$size,certSha256:$certSha256,url:$url}' > "$out/update.json"
done
