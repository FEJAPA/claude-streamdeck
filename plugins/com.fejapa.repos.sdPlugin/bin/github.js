'use strict';
// Open pull requests, their checks and the contribution calendar, read with the
// GitHub CLI and the login it already has. Nothing is changed on GitHub.
const { run } = require('./lib/system');
const { find, whyNot } = require('./cli');

const PLACES = ['%ProgramFiles%\\GitHub CLI\\gh.exe'];
const RECENT_MS = 7 * 864e5; // a branch untouched for longer does not raise an alarm
const PULLS = 'https://github.com/pulls';
const CHECKS = 'statusCheckRollup{state}';
const QUERY = `{viewer{
  contributionsCollection{contributionCalendar{weeks{contributionDays{contributionCount}}}}
  pullRequests(states:OPEN,first:30,orderBy:{field:UPDATED_AT,direction:DESC}){totalCount nodes{number url repository{name} commits(last:1){nodes{commit{${CHECKS}}}}}}
  repositories(first:15,orderBy:{field:PUSHED_AT,direction:DESC},affiliations:[OWNER,COLLABORATOR,ORGANIZATION_MEMBER]){nodes{name url pushedAt defaultBranchRef{target{... on Commit{${CHECKS}}}}}}
 }
 review:search(query:"is:open is:pr review-requested:@me archived:false",type:ISSUE,first:1){issueCount}}`;

const stateOf = (commit) => {
  const s = commit && commit.statusCheckRollup && commit.statusCheckRollup.state;
  return s === 'FAILURE' || s === 'ERROR' ? 'fail' : s === 'PENDING' || s === 'EXPECTED' ? 'run' : s === 'SUCCESS' ? 'ok' : '';
};
const safe = (url) => (/^https:\/\/github\.com\/[\w./-]+$/.test(url) ? url : PULLS);

// { open, review, state, what, passed, url, weeks }; { fault: 'login' } when
// GitHub refuses the login; null when the answer has no numbers.
// state: 'fail' or 'run' for any pull request or recent main branch (what: which
// one); 'ok' when every open pull request passed, 'part' when some (passed: how
// many) did; '' when nothing was checked.
function parse(out, now = Date.now()) {
  try {
    const { viewer, review } = JSON.parse(out).data;
    const pulls = viewer.pullRequests.nodes.filter(Boolean);
    const checked = pulls.map((p) => ({ what: `${p.repository.name} #${p.number}`, url: p.url, state: stateOf((p.commits.nodes[0] || {}).commit) }));
    const items = [
      ...checked,
      ...viewer.repositories.nodes.filter((r) => r && now - Date.parse(r.pushedAt) < RECENT_MS)
        .map((r) => ({ what: r.name, url: `${r.url}/actions`, state: stateOf((r.defaultBranchRef || {}).target) })),
    ];
    const first = (state) => items.find((i) => i.state === state);
    const alarm = first('fail') || first('run');
    const passed = checked.filter((i) => i.state === 'ok').length;
    const total = viewer.pullRequests.totalCount; // may be more than were read
    const calm = !total ? (first('ok') ? 'ok' : '') : passed === total ? 'ok' : passed ? 'part' : '';
    return {
      open: total,
      review: review.issueCount,
      state: alarm ? alarm.state : calm,
      what: alarm ? alarm.what : '',
      passed,
      url: safe(alarm ? alarm.url : review.issueCount ? `${PULLS}/review-requested` : pulls.length ? pulls[0].url : PULLS),
      weeks: viewer.contributionsCollection.contributionCalendar.weeks.map((w) => w.contributionDays.map((d) => d.contributionCount)),
    };
  } catch {
    return /bad credentials/i.test(out || '') ? { fault: 'login' } : null;
  }
}

// An organization that blocks the CLI makes it report an error next to the rest.
async function read() {
  const gh = find(PLACES, 'gh');
  return parse(await run(gh, ['api', 'graphql', '--hostname', 'github.com', '-f', `query=${QUERY}`], 20e3, { anyExit: true }))
    || whyNot(gh, ['config', 'get', 'user', '-h', 'github.com'], ['GH_TOKEN', 'GITHUB_TOKEN']);
}

module.exports = { read, parse, HOME: PULLS };
