#!/usr/bin/env bash
set -euo pipefail
mkdir -p android-alpha-report
trap 'adb logcat -d -t 2500 > android-alpha-report/logcat.txt || true; adb shell wm size reset || true; adb shell wm density reset || true' EXIT
app="$(find alpha-apks -name app-debug.apk -print -quit)"
test_apk="$(find alpha-apks -name app-debug-androidTest.apk -print -quit)"
test -n "$app" && test -n "$test_apk"
adb wait-for-device
adb install -r "$app"
adb install -r "$test_apk"
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
adb shell input keyevent 82 || true
runner=studio.flint.mobile.test/studio.flint.mobile.NativeCodecSmoke
run_test() {
  local report="$1" marker="$2"; shift 2
  adb shell am instrument -w -r "$@" "$runner" | tee "android-alpha-report/$report.txt"
  grep -F "$marker" "android-alpha-report/$report.txt"
  if grep -E 'FAIL:|INSTRUMENTATION_FAILED|INSTRUMENTATION_ABORTED' "android-alpha-report/$report.txt"; then
    return 1
  fi
  grep -q 'INSTRUMENTATION_CODE: -1' "android-alpha-report/$report.txt"
}
adb shell wm size 780x1688
adb shell wm density 320
run_test phone 'PASS: Android editor phone launch and persistence.' -e mode editor -e layout phone
adb shell am force-stop studio.flint.mobile
adb shell wm size 1600x2200
adb shell wm density 320
run_test tablet 'PASS: Android editor tablet launch and persistence.' -e mode editor -e layout tablet
adb shell am force-stop studio.flint.mobile
run_test codecs 'PASS: Native AVC/AAC encoding, remux, source frame timing and colors.'
adb shell am force-stop studio.flint.mobile
run_test proxy 'PASS: Native proxy dimensions, timing, color and cancellation.' -e mode proxy
