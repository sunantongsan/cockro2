#!/usr/bin/env bash
# Build a self-contained test APK with the Android SDK and JDK.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Android SDK required}}"
bt="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/assets/art" "$out/classes" "$out/dex" android/out
python3 - "$out/assets" <<'PYTHON'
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
shutil.copy("android/legacy-storage.html", dest)
PYTHON
"$bt/aapt2" compile --dir android/res -o "$out/res.zip"
"$bt/aapt2" link --manifest android/AndroidManifest.xml -I "$platform" -A "$out/assets" -o "$out/raw.apk" "$out/res.zip"
javac --release 8 -classpath "$platform" -d "$out/classes" android/src/dev/joi/rift/*.java
jar cf "$out/code.jar" -C "$out/classes" .
"$bt/d8" --lib "$platform" --min-api 24 --output "$out/dex" "$out/code.jar"
(cd "$out/dex" && zip -q -0 "$out/raw.apk" classes.dex)
"$bt/zipalign" -f -p 4 "$out/raw.apk" "$out/aligned.apk"
key="${JOI_TEST_KEYSTORE:-$HOME/.android/joi-test.jks}"
mkdir -p "$(dirname "$key")"
if [[ ! -e "$key" ]]; then
  keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias joi-test -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Joi Android Test"
fi
"$bt/apksigner" sign --ks "$key" --ks-key-alias joi-test --ks-pass pass:android --key-pass pass:android --out android/out/Joi-Rift-Defense.apk "$out/aligned.apk"
"$bt/apksigner" verify --verbose android/out/Joi-Rift-Defense.apk
"$bt/aapt" dump badging android/out/Joi-Rift-Defense.apk | sed -n '1,8p'
