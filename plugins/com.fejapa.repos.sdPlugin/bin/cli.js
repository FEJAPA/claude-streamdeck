'use strict';
// What the GitHub and GitLab CLIs have in common.
const fs = require('node:fs');
const { run, cleanPath } = require('./lib/system');

// Where the installers put the program, or else what the PATH has. Looked up at
// every use, so one installed meanwhile is found.
const find = (places, name) => places.map(cleanPath).find((f) => fs.existsSync(f)) || name;

// Why a program gave no numbers: it is not here, nobody is logged in, or null
// when it is neither, which leaves the connection. whoArgs: what makes it print
// the user name it has saved. envLogin: the variables that work as a login.
async function whyNot(exe, whoArgs, envLogin) {
  if ((await run(exe, ['--version'], 10e3)) === null) return { fault: 'missing' };
  if (envLogin.some((name) => process.env[name])) return null;
  const who = await run(exe, whoArgs, 10e3, { anyExit: true });
  return who !== null && !who.trim() ? { fault: 'login' } : null;
}

module.exports = { find, whyNot };
