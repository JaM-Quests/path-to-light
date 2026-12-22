import { mkdir, readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { renderSoundEffects } from "./sound-clips.mjs";

const root = new URL("../", import.meta.url);
const read = (file) => readFile(new URL(file, root), "utf8");

const entries = {
  STYLE: "src/style.css",
  STORY: "src/story.js",
  ENGINE: "src/engine.js",
  CANVAS: "src/canvas-3d.js",
  ROOM: "src/room.js",
  SOUND: "src/sound.js",
  GAME: "src/game.js"
};

const [template, packageJson, license, roomArtwork, bundle, sources] = await Promise.all([
  read("src/page.html"),
  read("package.json"),
  read("node_modules/three/LICENSE"),
  readFile(new URL("src/approved-room.webp", root)),
  build({
    entryPoints: [new URL("src/three-runtime.js", root).pathname],
    bundle: true,
    format: "iife",
    globalName: "SceneKit",
    minify: true,
    legalComments: "inline",
    write: false
  }),
  Promise.all(Object.entries(entries).map(async ([name, file]) => [name, await read(file)]))
]);

const { version } = JSON.parse(packageJson);
const replacements = new Map([
  ...sources,
  ["VERSION", version],
  ["ROOM_ARTWORK", JSON.stringify("data:image/webp;base64," + roomArtwork.toString("base64"))],
  ["SOUND_EFFECTS", JSON.stringify(renderSoundEffects())],
  ["VENDOR", "/*\n" + license + "\n*/\n" + bundle.outputFiles[0].text]
]);

let html = template;
for (const [name, source] of replacements) {
  const marker = "/*" + name + "*/";
  if (html.split(marker).length !== 2) throw new Error("Missing or repeated template marker " + name);
  if (name !== "STYLE" && /<\/script/i.test(source)) throw new Error("Unsafe inline script marker in " + name);
  html = html.replace(marker, () => source);
}

await mkdir(new URL("dist/", root), {recursive:true});
await writeFile(new URL("dist/index.html", root), html, "utf8");
