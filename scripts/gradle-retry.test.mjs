import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// 3 Dec 2026: the Android CI step failed because Maven Central answered "429 Too Many
// Requests" while Gradle downloaded libraries. The build now reuses downloaded libraries
// and tries again only when a download was refused, never for a real test failure.

const script = fileURLToPath(new URL("./gradle-retry.sh", import.meta.url));
const workflow = readFileSync(new URL("../.github/workflows/frontend-verify.yml", import.meta.url), "utf8");

// A fake android/gradlew that prints one scripted outcome per run.
function run(outcomes) {
  const dir = mkdtempSync(join(tmpdir(), "gradle-retry-"));
  try {
    mkdirSync(join(dir, "android"));
    writeFileSync(join(dir, "outcomes"), outcomes.join("\n") + "\n");
    writeFileSync(join(dir, "android", "gradlew"), [
      "n=$(cat runs 2>/dev/null || echo 0); n=$((n+1)); echo $n > runs",
      "line=$(sed -n \"${n}p\" outcomes)",
      "echo \"args: $*\"",
      "case \"$line\" in",
      "  ok) echo 'BUILD SUCCESSFUL'; exit 0 ;;",
      "  429) echo \"> Could not GET 'https://repo.maven.apache.org/x.pom'. Received status code 429 from server: Too Many Requests\"; exit 1 ;;",
      "  test) echo '> There were failing tests.'; exit 1 ;;",
      "  install) echo 'com.android.ddmlib.InstallException: Failed to install-write all apks'; echo '> There were failing tests.'; exit 1 ;;",
      "esac",
    ].join("\n") + "\n");
    const result = spawnSync("bash", [script, "-p", "android", ":app:assembleDebug"], {
      cwd: dir, encoding: "utf8", env: { ...process.env, GRADLE_RETRY_WAIT_SECONDS: "0" },
    });
    return { status: result.status, runs: Number(readFileSync(join(dir, "runs"), "utf8")), out: result.stdout };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a refused download is tried again, and the build passes once it gets through", () => {
  const result = run(["429", "429", "ok"]);
  assert.equal(result.status, 0);
  assert.equal(result.runs, 3);
  assert.match(result.out, /args: -p android :app:assembleDebug/);
  assert.match(result.out, /could not be downloaded \(attempt 1 of 3\)/);
});

test("a real failure (a failing test) fails at once, without trying again", () => {
  const result = run(["test", "ok"]);
  assert.equal(result.status, 1);
  assert.equal(result.runs, 1);
});

test("an emulator that would not take the test app is tried again (9 Dec, Android 7)", () => {
  const result = run(["install", "ok"]);
  assert.equal(result.status, 0);
  assert.equal(result.runs, 2);
  assert.match(result.out, /would not take the test app \(attempt 1 of 3\)/);
});

test("after three refused downloads it gives up and fails", () => {
  const result = run(["429", "429", "429", "ok"]);
  assert.equal(result.status, 1);
  assert.equal(result.runs, 3);
});

test("Android libraries come from Google's copy of Maven Central before Maven Central itself", () => {
  // 9 Dec 2026: Maven Central kept answering 429 to all three emulator jobs for minutes, longer than any retry waits.
  const gradle = readFileSync(new URL("../android/build.gradle", import.meta.url), "utf8");
  const blocks = gradle.split("repositories {").slice(1);
  assert.equal(blocks.length, 2, "buildscript and allprojects");
  for (const block of blocks) {
    const mirror = block.indexOf("https://maven-central.storage-download.googleapis.com/maven2/");
    assert.ok(mirror >= 0, "the Google mirror is listed");
    assert.ok(mirror < block.indexOf("mavenCentral()"), "the mirror comes before mavenCentral()");
  }
});

test("CI keeps downloaded Android libraries between runs, except for the signed release", () => {
  const [beforeRelease, release] = workflow.split(/\r?\n {2}android-release:/);
  const cached = beforeRelease.match(/cache: gradle/g) ?? [];
  const javaSetups = beforeRelease.match(/actions\/setup-java@/g) ?? [];
  assert.equal(cached.length, javaSetups.length, "every Android check job caches Gradle");
  assert.ok(javaSetups.length >= 4);
  assert.doesNotMatch(release, /cache: gradle/, "the signed release build starts clean");
  assert.match(beforeRelease, /run: bash scripts\/gradle-retry\.sh -p android :app:testDebugUnitTest/);
  assert.match(beforeRelease, /script: bash scripts\/gradle-retry\.sh -p android :app:connectedDebugAndroidTest/);
});
