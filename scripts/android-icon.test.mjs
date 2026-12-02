import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const res = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../android/app/src/main/res");
const densities = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const read = (file) => fs.readFileSync(path.join(res, file), "utf8");

test("the launcher icon is the vector wordmark on a full background, with a themed version", () => {
  for (const name of ["ic_launcher", "ic_launcher_round"]) {
    const xml = read(`mipmap-anydpi-v26/${name}.xml`);
    assert.match(xml, /<background android:drawable="@color\/ic_launcher_background"/);
    assert.match(xml, /<foreground android:drawable="@drawable\/ic_launcher_wordmark"/);
    assert.match(xml, /<monochrome android:drawable="@drawable\/ic_launcher_wordmark"/);
    // An inset background leaves an empty edge inside the launcher's mask.
    assert.doesNotMatch(xml, /<inset/);
  }
  assert.match(read("values/ic_launcher_background.xml"), /#FFFFFF/i);
});

test("older phones get every size, with transparency so there is no black frame", () => {
  const sizes = { ic_launcher: 48, ic_launcher_round: 48, ic_launcher_foreground: 108, ic_launcher_background: 108 };
  for (const [density, scale] of Object.entries(densities)) {
    for (const [name, dp] of Object.entries(sizes)) {
      const file = `mipmap-${density}/${name}.png`;
      const png = fs.readFileSync(path.join(res, file));
      const size = Math.round(dp * scale);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], file);
      assert.equal(png[25], 6, `${file} must keep its alpha channel`);
    }
  }
});

test("the launch picture is the first frame of the opening: white, the closed name, no spinner", () => {
  const styles = read("values/styles.xml");
  assert.match(styles, /windowSplashScreenBackground">#FFFFFF</);
  assert.match(styles, /windowSplashScreenAnimatedIcon">@drawable\/launch_word</);
  assert.match(styles, /postSplashScreenTheme">@style\/AppTheme\.NoActionBar</);
  assert.doesNotMatch(styles, /@drawable\/splash</);

  const word = read("drawable/launch_word.xml");
  const wordmark = fs.readFileSync(path.resolve(res, "../../../../../src/components/loading/wordmark.ts"), "utf8");
  const letters = [...wordmark.matchAll(/order: \d, path: "([^"]+)"/g)].map((match) => match[1].replace(/\s/g, ""));
  const drawn = [...word.matchAll(/pathData="([^"]+)"/g)].map((match) => match[1].replace(/\s/g, ""));
  assert.equal(drawn.length, 6);
  assert.deepEqual([...drawn].sort(), [...letters].sort(), "the launch picture and the opening share one set of outlines");

  const config = fs.readFileSync(path.resolve(res, "../../../../../capacitor.config.ts"), "utf8");
  assert.match(config, /androidSplashResourceName: "launch_screen"/);
  assert.match(config, /showSpinner: false/);
  assert.match(config, /launchFadeOutDuration: 0/);
});
