#!/usr/bin/env bash
set -euo pipefail
bt="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex"
"$bt/aapt2" link --manifest android/test/manifest.xml -I "$platform" -o "$work/harness.apk"
javac --release 8 -classpath "$platform" -d "$work/classes" android/test/Runner.java
jar cf "$work/tests.jar" -C "$work/classes" .
"$bt/d8" --lib "$platform" --min-api 24 --output "$work/dex" "$work/tests.jar"
(cd "$work/dex" && zip -q -0 "$work/harness.apk" classes.dex)
"$bt/zipalign" -f -p 4 "$work/harness.apk" "$work/aligned.apk"
"$bt/apksigner" sign --ks "$HOME/.android/joi-test.jks" --ks-key-alias joi-test --ks-pass pass:android --key-pass pass:android --out "$work/smoke.apk" "$work/aligned.apk"
adb install -r android/out/Joi-Rift-Defense.apk
adb install -r "$work/smoke.apk"
latest=$(curl -fsS "https://raw.githubusercontent.com/sunantongsan/cockro2/main/play/patch.json?time=$(date +%s)" | jq -r .revision)
launch(){
  adb shell am instrument -w -e mode "$1" -e revision "$latest" dev.joi.smoke/dev.joi.smoke.Runner | tee "$work/result"
  grep -F "PATCH_OK $latest " "$work/result" >/dev/null
}
launch online
adb shell am force-stop dev.joi.rift.test
adb shell svc wifi disable
adb shell svc data disable
launch offline
