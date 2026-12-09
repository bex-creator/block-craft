import { useEffect } from "react";
import { GAME_MARKUP } from "@/game-markup";

/* The engine is a set of classic scripts sharing one global lexical scope (see public/game).
   Order matters: later files extend the classes/registries declared by earlier ones. */
const SCRIPTS = [
  "three.min.js", "utils.js", "blocks.js", "blocks_ext.js", "recipes.js", "content_ext.js", "world.js", "biomes.js", "worldgen.js", "structures.js", "terrain_ext.js", "structures_ext.js",
  "redstone.js", "render.js", "entities.js", "mobmodels.js", "mobs.js", "player.js", "ui.js", "save.js", "net.js", "audio.js", "redstone_ext.js", "life_ext.js", "main.js", "net_ext.js", "fx_ext.js", "mcui.js",
];

let started = false;

function load(src: string): Promise<void> {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = `./game/${src}?v=5`;
    s.async = false;
    s.onload = () => res();
    s.onerror = () => rej(new Error("failed to load " + src));
    document.body.appendChild(s);
  });
}

export default function GameClient() {
  useEffect(() => {
    if (started) return;
    started = true;
    (async () => {
      for (const s of SCRIPTS) await load(s);
    })().catch((e) => console.error(e));
  }, []);
  return <div dangerouslySetInnerHTML={{ __html: GAME_MARKUP }} />;
}
