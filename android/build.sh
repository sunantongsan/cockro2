#!/usr/bin/env bash
# Build a self-contained test APK with the Android SDK and JDK.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Android SDK required}}"
bt="$sdk/build-tools/35.0.0"
mkdir -p android/out
bash android/prepare-assets.sh
gradle -p android --no-daemon assembleRelease
key="${JOI_TEST_KEYSTORE:-$HOME/.android/joi-test.jks}"
mkdir -p "$(dirname "$key")"
if [[ ! -e "$key" ]]; then
  keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias joi-test -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Joi Android Test"
fi
unsigned=$(find android/build/outputs/apk/release -name '*-unsigned.apk' -print -quit)
"$bt/apksigner" sign --ks "$key" --ks-key-alias joi-test --ks-pass pass:android --key-pass pass:android --out android/out/PotDuck.apk "$unsigned"
"$bt/apksigner" verify --verbose android/out/PotDuck.apk
"$bt/aapt" dump badging android/out/PotDuck.apk | sed -n '1,8p'
