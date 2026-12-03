#!/usr/bin/env bash
set -euo pipefail
umask 077
work=$(mktemp -d "$RUNNER_TEMP/dn-upgrade.XXXXXXXX")
emulator_pid=
cleanup() {
  if [[ -n "$emulator_pid" ]]; then kill "$emulator_pid" 2>/dev/null || true; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
# This throwaway test key is scoped to a disposable emulator. No test-signed file is uploaded.
export DN_EMULATOR_PASS
DN_EMULATOR_PASS=$(openssl rand -hex 32)
keytool -genkeypair -storetype PKCS12 -keystore "$work/test.p12" -alias ci -keyalg RSA \
  -keysize 2048 -validity 2 -dname 'CN=DN CI Emulator' -storepass:env DN_EMULATOR_PASS
tools="$ANDROID_HOME/build-tools/35.0.0"
for kind in baseline release; do
  "$tools/zipalign" -P 16 -f 4 "unsigned-release/$kind/unsigned.apk" "$work/aligned.apk"
  "$tools/apksigner" sign --ks "$work/test.p12" --ks-pass env:DN_EMULATOR_PASS \
    --out "$work/$kind.apk" "$work/aligned.apk"
done
unset DN_EMULATOR_PASS
image='system-images;android-35;google_apis;x86_64'
sdkmanager --install emulator "$image"
printf 'no\n' | avdmanager create avd -n dn-upgrade -k "$image" --device pixel_2
"$ANDROID_HOME/emulator/emulator" -avd dn-upgrade -no-window -noaudio -no-boot-anim \
  -no-snapshot -gpu swiftshader_indirect > "$work/emulator.log" 2>&1 &
emulator_pid=$!
timeout 150 adb wait-for-device || { tail -30 "$work/emulator.log"; exit 1; }
timeout 240 bash -c 'until [[ "$(adb shell getprop sys.boot_completed | tr -d "\r")" == 1 ]]; do sleep 3; done'
python3 scripts/android/verify-upgrade.py "$work/baseline.apk" "$work/release.apk"
