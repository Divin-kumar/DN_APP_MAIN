#!/usr/bin/env bash
set -euo pipefail
channel=${1:?Specify debug, bootstrap or release}
case "$channel" in
  debug) builds=(debug) ;;
  bootstrap) builds=(baseline release) ;;
  release) builds=(release) ;;
  *) exit 2 ;;
esac
base_code=$((1000 + GITHUB_RUN_NUMBER * 2))
tools="$ANDROID_HOME/build-tools/35.0.0"
for kind in "${builds[@]}"; do
  export DN_ANDROID_VERSION_CODE=$base_code VITE_DN_ANDROID_BASELINE=0
  if [[ "$kind" == baseline ]]; then VITE_DN_ANDROID_BASELINE=1; fi
  if [[ "$channel" == bootstrap && "$kind" == release ]]; then DN_ANDROID_VERSION_CODE=$((base_code + 1)); fi
  npm run build -- --mode android
  if [[ -f android/gradlew ]]; then
    npx --no-install cap sync android
  else
    npx --no-install cap add android
  fi
  node scripts/prepare-android-prototype.mjs
  # Capacitor 7.6.11 uses Gradle 8.11.1. Fetch only the runtime and verify Gradle's checksum.
  wrapper=android/gradle/wrapper/gradle-wrapper.properties
  grep -Eq '^distributionUrl=.*gradle-8\.11\.1-(all|bin)\.zip$' "$wrapper"
  sed -i -e 's#^distributionUrl=.*#distributionUrl=https\://downloads.gradle.org/distributions/gradle-8.11.1-bin.zip#' \
    -e 's/^networkTimeout=.*/networkTimeout=120000/' -e '/^distributionSha256Sum=/d' "$wrapper"
  echo 'distributionSha256Sum=f397b287023acdba1e9f6fc5ea72d22dd63669d59ed4a289a29b1a76eee151c6' >> "$wrapper"
  variant=Release
  [[ "$kind" != debug ]] || variant=Debug
  for attempt in 1 2 3; do
    if (cd android && bash gradlew --no-daemon "assemble$variant") 2>&1 | tee "$RUNNER_TEMP/dn-gradle.log"; then break; fi
    if [[ "$attempt" == 3 ]] || ! grep -Eqi 'status code (429|502|503|504)|429 Too Many Requests' "$RUNNER_TEMP/dn-gradle.log"; then exit 1; fi
    sleep "$((attempt * 60))"
  done
  if [[ "$kind" == debug ]]; then
    apk=android/app/build/outputs/apk/debug/app-debug.apk
    app_id=com.dn.offline
    mkdir -p android-artifact
    "$tools/apksigner" verify "$apk"
    cp "$apk" android-artifact/DN_Android_UPDATER_TEST.apk
    (cd android-artifact && sha256sum DN_Android_UPDATER_TEST.apk > SHA256SUMS.txt)
  else
    apk=android/app/build/outputs/apk/release/app-release-unsigned.apk
    app_id=com.dn.offline.stable
    mkdir -p "unsigned-release/$kind"
    cp "$apk" "unsigned-release/$kind/unsigned.apk"
  fi
  "$tools/aapt" dump permissions "$apk" > "$RUNNER_TEMP/permissions.txt"
  for permission in INTERNET ACCESS_NETWORK_STATE REQUEST_INSTALL_PACKAGES; do
    grep -Fq "android.permission.$permission" "$RUNNER_TEMP/permissions.txt"
  done
  "$tools/aapt" dump badging "$apk" > "$RUNNER_TEMP/badging.txt"
  head -n 1 "$RUNNER_TEMP/badging.txt" | grep -F "name='$app_id' versionCode='$DN_ANDROID_VERSION_CODE'"
  if [[ "$kind" == debug ]]; then
    cp "$RUNNER_TEMP/permissions.txt" android-artifact/apk-permissions.txt
    head -n 1 "$RUNNER_TEMP/badging.txt" > android-artifact/apk-package.txt
  fi
done
