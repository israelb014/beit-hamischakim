#!/usr/bin/env bash
# Android TV monkey test (run against a booted emulator or a device on adb).
#   tests/android-monkey.sh path/to/app.apk [monkey-events] [keyevent-rounds]
# 1. installs the APK and launches it from the TV launcher intent
# 2. `adb shell monkey` restricted to the app (D-pad, OK, touch, motion; Home/Back excluded so the
#    monkey can't leave the app by itself — Back is tested separately below)
# 3. random sequences of `adb shell input keyevent` with arrows, OK, BACK, Escape and gamepad B (Circle)
# Fails if the app process dies, the app is no longer in front (e.g. Back closed it), an ANR or a
# crash shows up in logcat, or the page logs an uncaught JavaScript error.
set -u
APK=${1:?apk}
EVENTS=${2:-6000}
ROUNDS=${3:-40}
PKG=io.github.israelb014.beithamischakim
OUT=${MONKEY_OUT:-monkey-out}
mkdir -p "$OUT"
fail() { echo "FAIL: $*"; adb logcat -d > "$OUT/logcat.txt" 2>/dev/null; adb shell screencap -p /sdcard/fail.png >/dev/null 2>&1 && adb pull -q /sdcard/fail.png "$OUT/fail.png" >/dev/null 2>&1; exit 1; }
alive() { adb shell pidof "$PKG" | tr -d '\r'; }
front() { adb shell dumpsys activity activities | grep -m1 topResumedActivity | grep -q "$PKG"; }

adb install -r "$APK" >/dev/null || fail "install"
adb shell am force-stop "$PKG"
adb logcat -c
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER -n "$PKG/.MainActivity" >/dev/null || fail "launch"
sleep 12
PID=$(alive); [ -n "$PID" ] || fail "app not running after launch"
front || fail "app not in front after launch"
echo "launched, pid $PID"

check() {
  local now; now=$(alive)
  [ -n "$now" ] || fail "$1: app process died"
  [ "$now" = "$PID" ] || fail "$1: app restarted (pid $PID -> $now)"
  front || fail "$1: app is no longer in front (closed by Back?)"
  if adb logcat -d | grep -E "FATAL EXCEPTION|ANR in $PKG|Process: $PKG" | grep -q .; then fail "$1: crash/ANR in logcat"; fi
  if adb logcat -d -s Capacitor/Console:E chromium:E | grep -iE "Uncaught|TypeError|ReferenceError" | grep -v -iE "peerjs|net::" | grep -q .; then
    adb logcat -d -s Capacitor/Console:E chromium:E | grep -iE "Uncaught|TypeError|ReferenceError" | tail -5
    fail "$1: uncaught JavaScript error"
  fi
}

# --- 1. monkey (several chunks so we can check in between)
CHUNK=1000
done_ev=0
while [ $done_ev -lt "$EVENTS" ]; do
  adb shell monkey -p "$PKG" --throttle 60 --pct-syskeys 0 --pct-appswitch 0 --pct-anyevent 0 \
    --pct-nav 35 --pct-majornav 25 --pct-touch 25 --pct-motion 10 --pct-trackball 5 \
    -s $RANDOM -v $CHUNK > "$OUT/monkey-$done_ev.txt" 2>&1
  grep -qE "CRASH|NOT RESPONDING|Monkey aborted" "$OUT/monkey-$done_ev.txt" && fail "monkey reported a crash (see $OUT/monkey-$done_ev.txt)"
  done_ev=$((done_ev + CHUNK))
  check "monkey $done_ev events"
  echo "monkey: $done_ev/$EVENTS events ok"
done

# --- 2. remote-control key sequences: arrows, OK, BACK (+ Escape and gamepad Circle)
KEYS=(KEYCODE_DPAD_UP KEYCODE_DPAD_DOWN KEYCODE_DPAD_LEFT KEYCODE_DPAD_RIGHT KEYCODE_DPAD_CENTER KEYCODE_DPAD_CENTER KEYCODE_ENTER KEYCODE_BACK KEYCODE_BACK KEYCODE_ESCAPE KEYCODE_BUTTON_B KEYCODE_BUTTON_A)
for r in $(seq 1 "$ROUNDS"); do
  seq_keys=""
  for k in $(seq 1 25); do seq_keys="$seq_keys ${KEYS[$((RANDOM % ${#KEYS[@]}))]}"; done
  # shellcheck disable=SC2086
  adb shell input keyevent $seq_keys
  sleep 0.5
  check "keyevent round $r"
done
echo "keyevents: $ROUNDS rounds x 25 keys ok"

# --- 3. Back from deep inside must never close the app: 30 x BACK in a row
for k in $(seq 1 30); do adb shell input keyevent KEYCODE_BACK; sleep 0.25; done
sleep 1
check "30 x BACK"
echo "30 x BACK: app still open"
adb logcat -d > "$OUT/logcat.txt"
echo "PASS: android monkey ($EVENTS monkey events, $ROUNDS keyevent rounds, 30 x BACK)"
