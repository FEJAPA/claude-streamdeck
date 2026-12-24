'use strict';
// Opens programs, games and projects, and turns a game mode on and off.
// Every path comes from the settings of the key.
const fs = require('node:fs');
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { launch, cleanPath } = require('./lib/system');
const gameMode = require('./game-mode');
const { exists, gitState } = require('./project');
const faces = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.launcher.');
const GIT_MS = 30e3;
const TICK_MS = 10e3;
const GAME_MODE_FILE = 'game-mode.txt';
const IMAGE_TYPES = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.gif': 'gif' };
const EDITORS = ['%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe', '%ProgramFiles%\\Microsoft VS Code\\Code.exe'];

const git = new Map(); // project path -> { at, state: gitState() }
const images = new Map(); // image path -> data URI
let gameModeOn = false;
let gameModeBusy = false;

function image(file) {
  if (!file) return null;
  if (!images.has(file)) {
    try {
      const type = IMAGE_TYPES[path.extname(file).toLowerCase()];
      if (!type) throw new Error('use a png, jpg or gif file');
      images.set(file, `data:image/${type};base64,${fs.readFileSync(file).toString('base64')}`);
    } catch (e) {
      deck.log(`image failed: ${e}`); // tried again the next time the key is shown
      return null;
    }
  }
  return images.get(file);
}

function face({ kind, settings }) {
  if (kind === 'launch') return image(cleanPath(settings.image)) || faces.launchKey(String(settings.big || '?'), String(settings.label || ''), settings.color);
  if (kind === 'gamemode') return faces.gameModeKey(gameModeOn);
  if (kind !== 'project') return null;
  const dir = cleanPath(settings.path);
  const g = git.get(dir);
  return faces.projectKey(String(settings.name || path.basename(dir) || 'projeto'), g ? g.state : null);
}

async function gitTick() {
  const dirs = new Set([...deck.keys.values()].filter((k) => k.kind === 'project').map((k) => cleanPath(k.settings.path)).filter(Boolean));
  const now = Date.now();
  await Promise.all([...dirs].map(async (dir) => {
    const last = git.get(dir);
    if (last && now - last.at < GIT_MS) return;
    const mine = { at: now, state: last ? last.state : null };
    git.set(dir, mine);
    const state = await gitState(dir);
    if (git.get(dir) !== mine) return; // a press asked again meanwhile
    mine.state = state;
    deck.drawKinds('project');
  }));
}

// Without an editor in the settings, VS Code where its installers put it.
const editorOf = (settings) => cleanPath(settings.editor) || EDITORS.map(cleanPath).find((f) => fs.existsSync(f)) || '';

// One argument per line, so the quotes that a shortcut needs around spaces go.
// A list is taken as it is.
const argsOf = (args) => (Array.isArray(args) ? args.map(String) : String(args || '').split('\n').map((l) => cleanPath(l).replaceAll('"', '')).filter(Boolean));

async function open(target, args, missing = 'nothing to open: fill in the settings of the key') {
  if (!target) throw new Error(missing);
  return launch(target, args);
}

async function openProject(settings) {
  const dir = cleanPath(settings.path);
  if (dir && !(await exists(dir))) throw new Error(`no such folder: ${dir}`);
  return dir ? open(editorOf(settings), [dir], 'no editor: VS Code was not found, choose one in the settings of the key') : open('');
}

async function loadGameMode() {
  const pid = Number(deck.load(GAME_MODE_FILE)) || 0;
  if (!pid || ((await gameMode.wallpaper()) || {}).pid !== pid || gameModeBusy) return;
  gameModeOn = true;
  deck.drawKinds('gamemode');
}

async function pressGameMode(context, settings) {
  if (gameModeBusy) return;
  gameModeBusy = true;
  gameModeOn = !gameModeOn;
  deck.drawKinds('gamemode');
  const ok = await deck.report(context, gameMode.set(gameModeOn, settings.discord !== false));
  if (!ok) gameModeOn = !gameModeOn;
  // The process of the paused Wallpaper Engine is kept: a new one plays.
  deck.save(GAME_MODE_FILE, String((gameModeOn && ((await gameMode.wallpaper()) || {}).pid) || 0));
  gameModeBusy = false;
  deck.drawKinds('gamemode');
}

function press(context, { kind, settings }) {
  if (kind === 'gamemode') pressGameMode(context, settings);
  else if (kind === 'launch') deck.report(context, open(cleanPath(settings.target), argsOf(settings.args)));
  else {
    const dir = cleanPath(settings.path);
    if (git.has(dir)) git.get(dir).at = 0;
    gitTick();
    deck.report(context, openProject(settings));
  }
}

deck.run({
  face,
  press,
  appear: (context, key) => key.kind === 'project' && gitTick(),
  settings(context, key) {
    images.delete(cleanPath(key.settings.image)); // read again: the file may be new
    if (key.kind === 'project') gitTick();
  },
});
setInterval(gitTick, TICK_MS);
loadGameMode();
