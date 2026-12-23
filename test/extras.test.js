'use strict';
// The other plugins. Each one runs in its own process: `node --test` starts
// this file once and it starts itself again for every plugin.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const only = process.env.EXTRA;
const suites = {
  async 'pc-monitor'({ programs, start, sleep }) {
    programs.answer = async (file) => (file === 'nvidia-smi' ? '64, 30, 8192, 16384, 120.5\n' : null);
    const deck = await start('pc-monitor');
    for (const view of ['gpu', 'vram', 'cpu', 'ram']) deck.appear('sensor', view, { view });
    await sleep(3300);
    assert.match(deck.face('gpu'), /64°[^]*30% 121W/);
    assert.match(deck.face('vram'), /50%[^]*8,0 de 16 GB/);
    assert.match(deck.face('cpu'), /CPU[^]*\d+%/);
    assert.match(deck.face('ram'), /RAM[^]*\d+%/);
    await deck.tap('gpu');
    assert.equal(deck.sent.findLast((m) => m.event === 'setSettings').payload.graph, true);
    await deck.tap('gpu');
    programs.answer = async () => '64, 30, 8192, 16384, [N/A]\n';
    await sleep(3000);
    assert.match(deck.face('gpu'), /30% de uso/); // no power reading is not 0 W
    programs.answer = async () => null;
    await sleep(3000);
    assert.match(deck.face('vram'), /sem dados/);
  },
  async launcher({ programs, start, sleep, temp }) {
    let wallpaper = '7|C:\\we\\wallpaper64.exe';
    let discord = true;
    let changes = ' M a\n';
    programs.answer = async (file, args, options) => {
      if (file === 'git') return changes;
      if (file === 'tasklist') return discord ? '"Discord.exe","1"' : 'INFO';
      if (file.endsWith('wallpaper64.exe')) return '';
      if (args.includes('Get-Process wallpaper')) return wallpaper;
      return options.env ? '' : null; // the elevated start
    };
    programs.spawnError = (file) => (file.includes('admin') ? 'EACCES' : file.includes('sumiu') || file.endsWith('Update.exe') ? 'ENOENT' : '');
    process.env.LOCALAPPDATA = temp;
    process.env.ProgramFiles = temp;
    const png = path.join(temp, 'icone.png');
    fs.writeFileSync(png, 'x');
    const deck = await start('launcher');
    deck.appear('launch', 'a', { target: '"C:\\jogo\\jogo.exe"', args: '-dx12\n\n"C:\\a b\\x.cfg"\n--path="C:\\x y"', big: 'J', label: 'Jogo' });
    deck.appear('launch', 'b', { target: 'steam://rungameid/1' });
    deck.appear('launch', 'c', { target: 'C:\\admin.exe', image: png });
    deck.appear('launch', 'd', { target: 'C:\\sumiu.exe' });
    deck.appear('launch', 'e');
    deck.appear('project', 'p', { path: 'C:\\codigo\\meu-app', editor: 'C:\\editor.exe' });
    deck.appear('gamemode', 'g');
    await sleep(100);
    assert.match(deck.face('a'), />J<[^]*Jogo/);
    assert.match(deck.face('c'), /^data:image\/png/);
    assert.match(deck.face('p'), /meu-app[^]*1 mud\./);
    for (const c of ['a', 'b', 'c', 'd', 'e']) await deck.tap(c);
    assert.ok(programs.calls.includes('C:\\jogo\\jogo.exe -dx12 C:\\a b\\x.cfg --path=C:\\x y'));
    assert.ok(programs.calls.includes('rundll32.exe url.dll,FileProtocolHandler steam://rungameid/1'));
    assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((c) => [deck.count('showOk', c), deck.count('showAlert', c)]), [[1, 0], [1, 0], [1, 0], [0, 1], [0, 1]]);
    assert.match(deck.log(), /ENOENT/);
    assert.match(deck.log(), /nothing to open/);
    changes = ' M a\n M b\n';
    await deck.tap('p');
    assert.ok(programs.calls.includes('C:\\editor.exe C:\\codigo\\meu-app'));
    assert.match(deck.face('p'), /2 mud\./);

    deck.appear('project', 'q', { path: 'C:\\codigo\\outro' }); // no VS Code here and no editor chosen
    await deck.tap('q');
    assert.match(deck.log().trim().split('\n').pop(), /no editor/);

    const wallpaperCalls = () => programs.calls.filter((c) => c.startsWith('C:\\we')).map((c) => c.split(' ').pop());
    const saved = () => fs.readFileSync(path.join(deck.root, 'data', 'game-mode.txt'), 'utf8');
    await deck.tap('g');
    assert.match(deck.face('g'), />ON</);
    assert.equal(saved(), '7');
    await deck.tap('g');
    assert.match(deck.face('g'), />OFF</);
    assert.deepEqual(wallpaperCalls(), ['pause', 'play']);
    discord = false; // not installed: the rest works
    await deck.tap('g');
    await deck.tap('g');
    assert.deepEqual([wallpaperCalls().length, deck.count('showAlert', 'g')], [4, 0]);
    fs.mkdirSync(path.join(temp, 'Discord'));
    fs.writeFileSync(path.join(temp, 'Discord', 'Update.exe'), ''); // installed but does not start: nothing stays half done
    await deck.tap('g');
    assert.match(deck.face('g'), />OFF</);
    assert.equal(deck.count('showAlert', 'g'), 1);
    assert.deepEqual(wallpaperCalls().slice(4), ['pause', 'play']);
    wallpaper = '7|'; // Windows does not tell where it is
    await deck.tap('g');
    assert.match(deck.face('g'), />OFF</);
    assert.match(deck.log(), /running as administrator/);
    wallpaper = '';
    deck.emit('didReceiveSettings', 'g', { payload: { settings: { discord: false } } });
    await deck.tap('g');
    assert.match(deck.face('g'), />ON</);
  },
  async 'discord-keys'({ programs, start, sleep }) {
    let open = true;
    programs.answer = async () => (open ? '"Discord.exe","1"' : 'INFO');
    const deck = await start('discord-keys');
    deck.appear('toggle', 'mic', { part: 'mic' });
    deck.appear('toggle', 'som', { part: 'som', fkey: '20' });
    await deck.tap('som');
    await deck.tap('mic'); // opening the microphone also brings the sound back
    await sleep(600);
    assert.match(deck.face('mic') + deck.face('som'), /MIC ON[^]*SOM ON/);
    programs.typed.length = 0;
    await deck.tap('mic');
    await sleep(600);
    assert.match(deck.face('mic'), /MIC MUDO/);
    await deck.tap('som');
    await sleep(600);
    assert.match(deck.face('som'), /SEM SOM/);
    assert.deepEqual(programs.typed, ['13', '20']);
    await deck.tap('mic');
    await sleep(600);
    assert.match(deck.face('mic') + deck.face('som'), /MIC ON[^]*SOM ON/);
    await deck.tap('mic', 800); // holding corrects the picture and presses nothing
    assert.equal(programs.typed.length, 3);
    await sleep(600);
    assert.match(deck.face('mic'), /MIC MUDO/);
    open = false;
    await deck.tap('mic');
    await sleep(600);
    assert.match(deck.face('mic'), /MIC MUDO/);
    assert.equal(deck.count('showAlert', 'mic'), 1);
    assert.match(deck.log(), /Discord\.exe is not running/);
  },
  async 'asus-fans'({ programs, start, sleep }) {
    let out = 'OK\r\n';
    programs.answer = async () => {
      await sleep(200);
      return out;
    };
    const deck = await start('asus-fans');
    deck.appear('mode', 't', { mode: 'turbo' });
    deck.appear('mode', 's', { mode: 'silent' });
    await deck.tap('t');
    assert.match(deck.face('t'), /trocando/);
    await deck.tap('s'); // one change at a time
    await sleep(250);
    assert.match(deck.face('t'), /ativo/);
    assert.equal(programs.calls.length, 1);
    assert.match(programs.calls[0], /fan\.ps1 -Mode turbo$/);
    out = 'FAIL no window';
    await deck.tap('s');
    await sleep(250);
    assert.match(deck.face('s'), /falhou/);
    assert.match(deck.face('t'), /ativo/);
    assert.match(deck.log(), /fan silent failed: FAIL no window/);
  },
  async 'memory-game'({ start, sleep }) {
    const deck = await start('memory-game');
    const all = ['a', 'b', 'c', 'd'];
    all.forEach((c) => deck.appear('card', c));
    const picture = {};
    for (const c of all) {
      await deck.tap(c);
      picture[c] = deck.face(c).replace(/<rect width="144"[^>]*>|<rect x="0" y="0" width="144" height="144"[^>]*>/g, '');
      await sleep(950);
    }
    for (const c of all) assert.doesNotMatch(picture[c], />\?</);
    const [first] = all;
    const pair = all.find((c) => c !== first && picture[c] === picture[first]);
    const rest = all.filter((c) => c !== first && c !== pair);
    for (const c of [first, pair, ...rest]) if (!/BOA!/.test(deck.face(c))) await deck.tap(c);
    assert.match(deck.face('a'), /BOA![^]*jogadas/);
    await deck.tap('a');
    assert.match(deck.face('a'), />\?</);
    await deck.tap('a');
    assert.doesNotMatch(deck.face('a'), />\?</);
    deck.emit('willDisappear', 'd'); // ends the game: no card stays up
    assert.match(deck.face('a'), />\?</);
  },
};

if (only) {
  suites[only](require('../tools/harness')).then(() => process.exit(0), (e) => {
    console.error(e);
    process.exit(1);
  });
} else {
  for (const name of Object.keys(suites)) {
    test(name, () => {
      const env = { ...process.env, EXTRA: name };
      delete env.NODE_TEST_CONTEXT;
      const r = spawnSync(process.execPath, [__filename], { env, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    });
  }
}
