#!/usr/bin/env bash
# Runs the Android Gradle build and tries again only when something outside our code failed:
# - a library download was refused, such as Maven Central answering "429 Too Many Requests" (3 Dec 2026);
# - the emulator would not take the test app ("Failed to install-write all apks" on Android 7, 9 Dec 2026).
# A failing test or compile error fails straight away. Usage: bash scripts/gradle-retry.sh <gradle args...>
set -uo pipefail

attempts="${GRADLE_RETRY_ATTEMPTS:-3}"
wait_step="${GRADLE_RETRY_WAIT_SECONDS:-60}"
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
status=1

for ((attempt = 1; attempt <= attempts; attempt++)); do
  bash android/gradlew "$@" 2>&1 | tee "$log"
  status=${PIPESTATUS[0]}
  [ "$status" -eq 0 ] && exit 0
  if grep -qE "Received status code (429|5[0-9]{2})|Could not (GET|HEAD|download) '|Read timed out|Connection reset|Connect timed out" "$log"; then
    reason="Android libraries could not be downloaded"
  elif grep -qE "InstallException: Failed to install-write all apks|ShellCommandUnresponsiveException" "$log"; then
    # The test app never reached the phone, so no test ran; the emulator is disposable, so installing again is safe.
    reason="The emulator would not take the test app"
  else
    exit "$status"
  fi
  if [ "$attempt" -lt "$attempts" ]; then
    wait=$((attempt * wait_step))
    echo "::warning::$reason (attempt $attempt of $attempts); trying again in ${wait}s."
    sleep "$wait"
  fi
done
exit "$status"
