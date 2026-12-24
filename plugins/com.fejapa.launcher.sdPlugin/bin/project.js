'use strict';
// What git says of a project folder.
const fs = require('node:fs/promises');
const path = require('node:path');
const { run } = require('./lib/system');

const exists = (file) => fs.access(file).then(() => true, () => false);

// The repository of a project folder: the folder, or the only one inside it.
// '' when neither is one.
async function repoOf(dir) {
  const isRepo = (d) => exists(path.join(d, '.git'));
  if (await isRepo(dir)) return dir;
  const inside = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const repos = [];
  for (const it of inside) if (it.isDirectory() && (await isRepo(path.join(dir, it.name)))) repos.push(path.join(dir, it.name));
  return repos.length === 1 ? repos[0] : '';
}

// What a project still has only on this computer: changed files, and commits of
// any branch that no remote had when git last heard from it (null without a
// remote). Null when it is not a git repository, { missing } when there is no such
// folder, { failed } when git did not answer. Reads only, never the network.
async function gitState(dir) {
  if (!(await exists(dir))) return { missing: true };
  const repo = await repoOf(dir);
  const git = (...args) => run('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', repo || dir, ...args], 10e3, { env: { GIT_NO_LAZY_FETCH: '1' } });
  const [status, remotes] = await Promise.all([git('status', '--porcelain', '--branch'), git('remote')]);
  if (status === null || remotes === null) return repo ? { failed: true } : null;
  const [head, ...changes] = status.split('\n').filter(Boolean);
  if (!remotes.trim()) return { changes: changes.length, unpushed: null };
  // The branches of Claude's agents are drafts; what is kept of them is merged.
  // What is checked out counts anyway, once there is a commit.
  const here = /^## (No commits yet|Initial commit) on /.test(head) ? [] : ['HEAD'];
  const ahead = await git('rev-list', '--count', ...here, '--exclude=worktree-*', '--branches', '--not', '--remotes');
  return ahead === null ? { failed: true } : { changes: changes.length, unpushed: Number(ahead) || 0 };
}

module.exports = { exists, gitState };
