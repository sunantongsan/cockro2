#!/usr/bin/env bash
# Build a self-contained test APK with the Android SDK and JDK.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Android SDK required}}"
bt="$sdk/build-tools/35.0.0"
mkdir -p android/out
rm -rf android/build/gameAssets
python3 - android/build/gameAssets <<'PYTHON'
import hashlib, json, shutil, sys
from pathlib import Path
dest = Path(sys.argv[1])
meta = json.loads(Path("play/patch.json").read_text())
for f in meta["files"]:
    src = Path("play") / f["path"]
    data = src.read_bytes()
    assert len(data) == f["bytes"] and hashlib.sha256(data).hexdigest() == f["sha256"], src
    target = dest / f["path"]
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
shutil.copy("play/patch.json", dest)
PYTHON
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
