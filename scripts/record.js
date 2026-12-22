// upload-recorder: adds one row to the table at the bottom of README.md for every push.
// Columns: Last updated (Taiwan time) | GitHub account | Summary (the commit titles).
// Pushes to any branch are recorded, but the README is only written on the default branch,
// so work branches never get extra commits from this bot.

const START = '<!-- upload-recorder:start -->';
const END = '<!-- upload-recorder:end -->';
const HEADER = '| Last updated | GitHub account | Summary |\n| --- | --- | --- |';
const TAG = '[upload-recorder]';

/** "2026-12-23 14:05 (UTC+8)" in the given time zone. */
function formatTime(date, timeZone = 'Asia/Taipei', label = 'UTC+8') {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} (${label})`;
}

/** Text that is safe inside one Markdown table cell. */
function cell(text, max = 300) {
  let t = String(text || '').replace(/\r?\n+/g, ' ').replace(/</g, '&lt;').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
  if (t.length > max) t = t.slice(0, max - 1).trimEnd() + '…';
  return t;
}

/** The commit titles of this push, without automatic merge messages and bot records.
 *  A merged pull request is one line ("Merged PR #5: title"): its commits were recorded when they
 *  were pushed to their branch. Commits by other people that came in with a merge are left out too. */
function summarize(commits, branch, defaultBranch, pusher) {
  const titles = [];
  let list = (commits || []).filter(c => !String(c.message || '').includes(TAG));
  const isPrMerge = c => /^Merge pull request #\d+/.test(String(c.message || ''));
  // Only the newest commit tells whether this push is a PR merge. Older PR merges in the list just
  // came along (for example when main was merged into a work branch) and were recorded before.
  const head = list[list.length - 1];
  if (head && isPrMerge(head)) list = [head];
  else list = list.filter(c => !isPrMerge(c));
  if (pusher && !(head && isPrMerge(head))) {
    const mine = list.filter(c => [c.author && c.author.username, c.committer && c.committer.username].includes(pusher));
    if (mine.length > 0) list = mine;
  }
  for (const c of list) {
    const msg = String(c.message || '');
    if (msg.includes(TAG)) continue;
    const [first, ...rest] = msg.split('\n');
    const pr = first.match(/^Merge pull request #(\d+)/);
    if (pr) {
      const title = rest.join(' ').trim();
      titles.push(title ? `Merged PR #${pr[1]}: ${title}` : `Merged PR #${pr[1]}`);
      continue;
    }
    // "Squash and merge" on the website: one commit by GitHub itself, titled "title (#5)".
    const squash = first.match(/^(.+) \(#(\d+)\)$/);
    if (squash && c === head && c.committer && c.committer.username === 'web-flow') {
      titles.push(`Merged PR #${squash[2]}: ${squash[1]}`);
      continue;
    }
    if (/^Merge (branch|remote-tracking branch|commit) /.test(first)) continue;
    if (first.trim()) titles.push(first.trim());
  }
  if (titles.length === 0) return null;
  const prefix = branch && branch !== defaultBranch ? `[${branch}] ` : '';
  return cell(prefix + titles.join('; '));
}

/** Where the table goes: [after START, before END], or null. The markers only count when they are
 *  alone on a line, so a README may also mention them in its text. */
function findTable(text) {
  const start = [...text.matchAll(new RegExp(`^${START}[ \\t]*\\r?$`, 'gm'))].pop();
  if (!start) return null;
  const a = start.index + START.length;
  const end = text.slice(a).match(new RegExp(`^${END}[ \\t]*\\r?$`, 'm'));
  return end ? [a, a + end.index] : null;
}

/** README text with the new row on top of the table (at most maxRows rows). */
function addRow(readme, row, maxRows) {
  let text = readme || '';
  if (!findTable(text)) {
    text = text.replace(/\s*$/, '') + `\n\n## Upload records\n\n${START}\n${END}\n`;
  }
  const [a, b] = findTable(text);
  const old = text.slice(a, b).split(/\r?\n/)
    .filter(l => l.startsWith('| ') && !l.startsWith('| Last updated') && !l.startsWith('| ---'));
  const rows = [row, ...old].slice(0, Math.max(1, maxRows));
  return text.slice(0, a) + '\n' + HEADER + '\n' + rows.join('\n') + '\n' + text.slice(b);
}

async function record({ github, context, core, options = {} }) {
  const p = context.payload;
  const maxRows = parseInt(options.maxRows || '50', 10);
  const readmePath = options.readmePath || 'README.md';
  const timeZone = options.timeZone || 'Asia/Taipei';
  const tzLabel = options.timeZoneLabel || 'UTC+8';

  if (p.deleted) { core.info('Branch deleted: nothing to record.'); return; }
  const pusher = (p.pusher && p.pusher.name) || context.actor;
  if (/\[bot\]$/.test(pusher) || pusher === 'github-actions') { core.info('Push by a bot: skipped.'); return; }

  const branch = String(p.ref || '').replace(/^refs\/heads\//, '');
  const defaultBranch = (p.repository && p.repository.default_branch) || 'main';
  const summary = summarize(p.commits, branch, defaultBranch, pusher);
  if (!summary) { core.info('Only merge or bot commits: skipped.'); return; }

  const row = `| ${formatTime(new Date(), timeZone, tzLabel)} | [${cell(pusher)}](https://github.com/${encodeURIComponent(pusher)}) | ${summary} |`;
  const { owner, repo } = context.repo;

  // Someone else may write the README at the same moment: read, change, write, and retry on a conflict.
  for (let attempt = 1; attempt <= 10; attempt++) {
    let sha, readme = '';
    try {
      const res = await github.rest.repos.getContent({ owner, repo, path: readmePath, ref: defaultBranch });
      sha = res.data.sha;
      readme = Buffer.from(res.data.content, 'base64').toString('utf8');
    } catch (e) {
      if (e.status !== 404) throw e;   // no README yet: make one
    }
    const updated = addRow(readme, row, maxRows);
    try {
      await github.rest.repos.createOrUpdateFileContents({
        owner, repo, path: readmePath, branch: defaultBranch, sha,
        message: `docs: upload record by ${pusher} ${TAG} [skip ci]`,
        content: Buffer.from(updated, 'utf8').toString('base64'),
      });
      core.info(`Recorded: ${row}`);
      return;
    } catch (e) {
      if ((e.status === 409 || e.status === 422) && attempt < 10) {
        await new Promise(r => setTimeout(r, 1000 * attempt + Math.random() * 1000));
        continue;
      }
      throw e;
    }
  }
}

module.exports = record;
module.exports.formatTime = formatTime;
module.exports.summarize = summarize;
module.exports.addRow = addRow;
module.exports.cell = cell;
