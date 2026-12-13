#!/usr/bin/env bash
set -euo pipefail
adb install -r android/out/Joi-Rift-Defense.apk
pkg=dev.joi.rift.test
launch() {
  adb shell am start -W -n "$pkg/dev.joi.rift.GameActivity"
  for attempt in $(seq 1 30); do
    if adb shell uiautomator dump /sdcard/joi-ui.xml >/dev/null 2>&1 && adb shell cat /sdcard/joi-ui.xml | grep -F 'เริ่มระลอก 1' >/dev/null; then return 0; fi
    sleep 1
  done
  adb logcat -d -s AndroidRuntime:E chromium:E
  return 1
}
launch
adb shell am force-stop "$pkg"
adb shell svc wifi disable
adb shell svc data disable
launch
# App now runs from the same verified content, entirely offline.
adb shell uiautomator dump /sdcard/joi-ui.xml >/dev/null
adb pull /sdcard/joi-ui.xml /tmp/joi-ui.xml >/dev/null
target=$(python3 - <<'PY'
import re, xml.etree.ElementTree as ET
for node in ET.parse('/tmp/joi-ui.xml').iter('node'):
    if 'หยุดเกมชั่วคราว' in (node.get('content-desc','')+node.get('text','')):
        x,y,r,b=map(int,re.findall(r'\d+',node.get('bounds')))
        print((x+r)//2,(y+b)//2)
        break
PY
)
test -n "$target"
adb shell input tap $target
adb shell uiautomator dump /sdcard/joi-ui.xml >/dev/null
adb pull /sdcard/joi-ui.xml /tmp/joi-ui.xml >/dev/null
python3 - <<'PY'
from pathlib import Path
import json, re, urllib.request, time
raw='https://raw.githubusercontent.com/sunantongsan/cockro2/main/play/patch.json?test='+str(int(time.time()))
latest=json.load(urllib.request.urlopen(raw,timeout=30))['revision']
ui=Path('/tmp/joi-ui.xml').read_text()
versions=[int(v) for v in re.findall(r'แพตช์ (\d+)',ui)]
print('Cached game revision after offline relaunch:',versions,'published:',latest)
assert latest in versions
PY
