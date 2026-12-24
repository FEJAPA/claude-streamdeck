'use strict';
// The files NVIDIA saves: one folder for each game.
const fs = require('node:fs/promises');
const path = require('node:path');

// The clips NVIDIA has saved, as paths; null when they could not be read. A
// folder that cannot be read is left out.
async function clips(dir) {
  try {
    const games = (await fs.readdir(dir, { withFileTypes: true })).filter((g) => g.isDirectory());
    const lists = await Promise.all(games.map(async (g) => (await fs.readdir(path.join(dir, g.name)).catch(() => [])).map((name) => path.join(dir, g.name, name))));
    return lists.flat().filter((file) => /\.DVR\.mp4$/i.test(file));
  } catch (e) {
    return e.code === 'ENOENT' ? [] : null;
  }
}

// The clip that is not among those of before, as { game, file, size }, or null.
async function newClip(dir, before, at) {
  for (const file of (await clips(dir)) || []) {
    if (before.has(file)) continue;
    const stat = await fs.stat(file).catch(() => null); // renamed meanwhile
    if (stat && stat.size > 0 && Math.max(stat.birthtimeMs, stat.mtimeMs) >= at) return { game: path.basename(path.dirname(file)), file, size: stat.size };
  }
  return null;
}

module.exports = { clips, newClip };
