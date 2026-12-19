// Adds type, source and evidence labels to a pull request when it opens, from
// rules that need no judgement. Run by .github/workflows/pr-labels.yml through
// actions/github-script; `labelsFor` is pure so it can be checked offline
// (pr-labels.test.mjs).
//
//   Bug            title/branch starts with fix, hotfix or bug
//   Feature        title/branch starts with feat or feature
//   Improvement    title/branch starts with refactor, perf, style, polish or design
//   documentation  docs prefix, or every changed file is Markdown / under docs/
//   Sentry         a sentry.io link or a sentry/ branch
//   v0, Base44     PRs opened by those tools (author or branch)
//   📷-browser ... an image or video in the Evidence section; "mobile" when the
//                  surrounding text names a phone, Android, iOS, PWA or mobile
//
// It only ever adds labels and only ones that already exist in the repo, so it
// never fights the PR status workflow, a person, or Hermes, which reads each new
// PR and adds whatever these rules can't decide. Re-running is harmless.

const TYPES = new Map([
  ['fix', 'Bug'], ['hotfix', 'Bug'], ['bug', 'Bug'], ['bugfix', 'Bug'],
  ['feat', 'Feature'], ['feature', 'Feature'],
  ['refactor', 'Improvement'], ['perf', 'Improvement'], ['style', 'Improvement'],
  ['polish', 'Improvement'], ['design', 'Improvement'],
]);

// Only media that is shown counts: an embedded image or video, or a link to a
// media file. A file name in prose ("regenerates favicon.png") is not evidence.
// A video dropped into a GitHub comment becomes a bare upload URL on its own
// line; an image becomes <img src="…/user-attachments/assets/…"> or ![…](…).
const VIDEO = /<video\b|\]\([^)]*\.(mp4|mov|webm)\b|^\s*<?https?:\/\/\S+\.(mp4|mov|webm)\b\S*\s*$|^\s*https:\/\/github\.com\/user-attachments\/assets\/[\w-]+\s*$/i;
const IMAGE = /<img\b|!\[[^\]]*\]\((?![^)]*\.(mp4|mov|webm)\b)|\]\([^)]*\.(png|jpe?g|gif|webp)\b/i;
// Bot footers (Cursor's "Open in Web", Pullfrog's logo) are <picture> badges.
const BADGE = /<picture\b/i;
const MOBILE = /\b(mobile|iphone|ios|android|pwa|phone|390\s*[x×]\s*844)\b/i;
const DESKTOP = /\b(desktop|browser|web)\b/i;

/**
 * Bug / Feature / Improvement from the first word of the title (after a ticket
 * id like "DEV-12:"), else the start of the branch name. The title wins: it is
 * what the author says the PR is, while branches get reused and tool-named.
 */
function typeLabel(title, branch) {
  const firstWord = title.match(/^\s*(?:[A-Z]+-\d+:\s*)?([A-Za-z]+)/)?.[1];
  // Branch names look like "theember/dev-12-fix-x", "fix/x" or "cursor/hotfix-y".
  const branchWords = branch.split(/[/_-]+/).slice(0, 2);
  for (const word of [firstWord, ...branchWords]) {
    const type = TYPES.get(word?.toLowerCase());
    if (type) return type;
  }
  return undefined;
}

/** 📷/🎥 × browser/mobile from media in the "Evidence" section (or the whole body). */
function evidenceLabels(body) {
  const section = body.match(/#+\s*evidence\b([\s\S]*?)(?=\n#+\s|$)/i)?.[1] ?? body;
  const text = section.replace(/<!--[\s\S]*?-->/g, '');
  // A line that only links a file says nothing about the surface; use the whole
  // section in that case.
  const sectionIsMobile = MOBILE.test(text) && !DESKTOP.test(text);
  const labels = new Set();
  for (const line of text.split('\n')) {
    if (BADGE.test(line)) continue;
    // A line can show a screenshot and a clip side by side; each one counts.
    const surface = sectionIsMobile || MOBILE.test(line) ? 'mobile' : 'browser';
    if (VIDEO.test(line)) labels.add(`🎥-${surface}`);
    if (IMAGE.test(line)) labels.add(`📷-${surface}`);
  }
  return labels;
}

/** Every label the rules pick for one pull request (repo label names not checked). */
function labelsFor({ title = '', branch = '', body = '', author = '', files = [] }) {
  const want = new Set(evidenceLabels(body));
  const type = typeLabel(title, branch);
  if (type) want.add(type);

  const isDoc = (file) => /\.(md|mdx)$/i.test(file) || /^docs?\//i.test(file);
  if (/^\s*docs(\([^)]*\))?!?:/i.test(title) || (files.length > 0 && files.every(isDoc))) want.add('documentation');

  const login = author.toLowerCase();
  const branchWords = branch.toLowerCase().split(/[/_-]+/);
  if (/sentry\.io\//i.test(body) || branchWords.includes('sentry')) want.add('Sentry');
  if (login.startsWith('v0') || branch.toLowerCase().startsWith('v0/')) want.add('v0');
  if (login.includes('base44') || branchWords.includes('base44')) want.add('Base44');
  return [...want];
}

async function run({ github, context, core }) {
  const { owner, repo } = context.repo;
  const number = Number(context.payload.pull_request?.number ?? context.payload.inputs?.pr);
  const [{ data: pr }, files, repoLabels] = await Promise.all([
    github.rest.pulls.get({ owner, repo, pull_number: number }),
    github.paginate(github.rest.pulls.listFiles, { owner, repo, pull_number: number, per_page: 100 }),
    github.paginate(github.rest.issues.listLabelsForRepo, { owner, repo, per_page: 100 }),
  ]);

  const want = labelsFor({
    title: pr.title ?? '',
    branch: pr.head.ref ?? '',
    body: pr.body ?? '',
    author: pr.user?.login ?? '',
    files: files.map((f) => f.filename),
  });
  core.info(`Rules matched: ${want.join(', ') || 'none'}`);

  // Only labels that exist here (matched case-insensitively, so "Bug" also finds
  // "bug"). addLabels is additive, so labels the PR already has are harmless.
  const byLower = new Map(repoLabels.map((l) => [l.name.toLowerCase(), l.name]));
  const add = want.map((name) => byLower.get(name.toLowerCase())).filter(Boolean);
  if (add.length === 0) return core.info('Nothing to add.');
  await github.rest.issues.addLabels({ owner, repo, issue_number: number, labels: add });
  core.info(`Added: ${add.join(', ')}`);
}

module.exports = { run, labelsFor };
