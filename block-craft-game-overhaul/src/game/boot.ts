/*
 * VOXELANDS bootstrap.
 * The engine is written as a set of classic scripts that share one global lexical scope.
 * They are bundled (as raw text, in dependency order) and evaluated as a single script so the
 * original architecture is preserved while Three.js comes from npm instead of a CDN.
 */
import * as THREE_NS from "three";
import utils from "./utils.js?raw";
import blocks from "./blocks.js?raw";
import recipes from "./recipes.js?raw";
import world from "./world.js?raw";
import redstone from "./redstone.js?raw";
import render from "./render.js?raw";
import entities from "./entities.js?raw";
import player from "./player.js?raw";
import ui from "./ui.js?raw";
import save from "./save.js?raw";
import net from "./net.js?raw";
import audio from "./audio.js?raw";
import main from "./main.js?raw";

const parts: [string, string][] = [
  ["utils", utils], ["blocks", blocks], ["recipes", recipes], ["world", world], ["redstone", redstone],
  ["render", render], ["entities", entities], ["player", player], ["ui", ui], ["save", save], ["net", net], ["audio", audio], ["main", main],
];

let started = false;
export function startGame() {
  if (started) return;
  started = true;
  (window as any).THREE = Object.assign({}, THREE_NS);
  const s = document.createElement("script");
  s.textContent = parts.map(([n, c]) => `/* ---- ${n}.js ---- */\n${c}`).join("\n;\n") + "\n//# sourceURL=voxelands-engine.js";
  document.body.appendChild(s);
}
