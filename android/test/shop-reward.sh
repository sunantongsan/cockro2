#!/usr/bin/env bash
set -euo pipefail
bt="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-36/android.jar"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex"
keytool -genkeypair -keystore "$work/test.jks" -storepass android -keypass android -alias smoke -keyalg RSA -dname "CN=Pot Duck emulator"
java -jar "$RUNNER_TEMP/bundletool.jar" build-apks --bundle="$1" --output="$work/game.apks" --connected-device --ks="$work/test.jks" --ks-key-alias=smoke --ks-pass=pass:android --key-pass=pass:android
java -jar "$RUNNER_TEMP/bundletool.jar" install-apks --apks="$work/game.apks"
sed -e 's/android:targetPackage="dev.joi.rift.test"/android:targetPackage="com.sunantongsan.networkcokcro"/' -e 's/dev.joi.smoke.Runner/dev.joi.smoke.ShopRewardRunner/' android/test/manifest.xml > "$work/AndroidManifest.xml"
"$bt/aapt2" link --manifest "$work/AndroidManifest.xml" -I "$platform" -o "$work/harness.apk"
javac --release 8 -classpath "$platform" -d "$work/classes" android/test/ShopRewardRunner.java
jar cf "$work/tests.jar" -C "$work/classes" .
"$bt/d8" --lib "$platform" --min-api 24 --output "$work/dex" "$work/tests.jar"
(cd "$work/dex" && zip -q -0 "$work/harness.apk" classes.dex)
"$bt/zipalign" -f -p 4 "$work/harness.apk" "$work/aligned.apk"
"$bt/apksigner" sign --ks "$work/test.jks" --ks-key-alias smoke --ks-pass pass:android --key-pass pass:android --out "$work/smoke.apk" "$work/aligned.apk"
adb install --no-incremental "$work/smoke.apk"
adb logcat -c
adb logcat -v time -s PotDuckSmoke:I AndroidRuntime:E Ads:I UserMessagingPlatform:I chromium:E > "$work/device.log" &
log_pid=$!
trap 'kill "$log_pid" 2>/dev/null || true; tail -100 "$work/device.log"; rm -rf "$work"' EXIT
adb shell am instrument -w -e revision "$(jq -r .revision play/patch.json)" dev.joi.smoke/dev.joi.smoke.ShopRewardRunner | tee "$work/result"
adb logcat -d -s PotDuckSmoke:I AndroidRuntime:E Ads:I | tail -60
grep -F 'SHOP_REWARD_OK +3' "$work/result"
