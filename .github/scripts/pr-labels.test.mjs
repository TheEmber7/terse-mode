// Rules in pr-labels.cjs, checked on hand-built pull requests. Run with
// `node --test .github/scripts/pr-labels.test.mjs` (node:test; this repo has no test runner).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

const { labelsFor, run } = createRequire(import.meta.url)('./pr-labels.cjs');

const labels = (pr) => labelsFor(pr).sort();

describe('type', () => {
  it('reads the conventional-commit prefix', () => {
    assert.deepEqual(labels({ title: 'fix(pwa): keep the tab bar on screen' }), ['Bug']);
    assert.deepEqual(labels({ title: 'feat: Finances page' }), ['Feature']);
    assert.deepEqual(labels({ title: 'perf!: faster board load' }), ['Improvement']);
  });

  it('reads the first word after a ticket id, and the branch', () => {
    assert.deepEqual(labels({ title: 'DEV-12: Fix the badge' }), ['Bug']);
    assert.deepEqual(labels({ title: 'Hotfix: crash', branch: 'x' }), ['Bug']);
    assert.deepEqual(labels({ title: 'Checklist header', branch: 'cursor/hotfix-y' }), ['Bug']);
    assert.deepEqual(labels({ title: 'Checklist header', branch: 'feature/header' }), ['Feature']);
  });

  it("trusts the title's own prefix over the branch name", () => {
    assert.deepEqual(labels({ title: 'refactor(checklist): review follow-ups', branch: 'fix/dev-342-review-findings' }), ['Improvement']);
    assert.deepEqual(labels({ title: 'feat: new card', branch: 'theember/fix-cards' }), ['Feature']);
  });

  it('is not fooled by words that are Object.prototype keys', () => {
    assert.deepEqual(labels({ title: 'constructor cleanup', branch: 'theember/x' }), []);
  });

  it('leaves titles it cannot read to Hermes', () => {
    assert.deepEqual(labels({ title: 'DEV-391: Checklist header in one row', branch: 'theember/dev-391-header' }), []);
  });
});

describe('documentation', () => {
  it('follows a docs prefix or a docs-only file list', () => {
    assert.deepEqual(labels({ title: 'docs(auth): why the PWA signed people out' }), ['documentation']);
    assert.deepEqual(labels({ title: 'Notes', files: ['README.md', 'docs/setup.txt'] }), ['documentation']);
    assert.deepEqual(labels({ title: 'Notes', files: ['README.md', 'src/app.ts'] }), []);
  });
});

describe('source', () => {
  it('spots Sentry, v0 and Base44', () => {
    assert.deepEqual(labels({ body: 'From https://sentry.io/issues/1/' }), ['Sentry']);
    assert.deepEqual(labels({ author: 'v0[bot]' }), ['v0']);
    assert.deepEqual(labels({ branch: 'base44/update' }), ['Base44']);
  });
});

describe('evidence', () => {
  const evidence = (section) => labels({ body: `## What changes\nStuff\n\n## Evidence\n${section}\n\n## Checks run\nnpm test` });

  it('labels a screenshot or a video by surface', () => {
    assert.deepEqual(evidence('![after](https://example.test/a.png)'), ['📷-browser']);
    assert.deepEqual(evidence('Desktop: ![after](https://example.test/a.png)\nPhone: <video src="https://example.test/b.mp4">'), ['🎥-mobile', '📷-browser']);
  });

  it('counts a screenshot and a video on the same line, and an embedded video once', () => {
    assert.deepEqual(evidence('![before](https://example.test/a.png) <video src="https://example.test/b.mp4"></video>'), ['🎥-browser', '📷-browser']);
    assert.deepEqual(evidence('![clip](https://example.test/b.mp4)'), ['🎥-browser']);
  });

  it('treats a bare GitHub upload URL as a video and <img> uploads as screenshots', () => {
    assert.deepEqual(evidence('https://github.com/user-attachments/assets/0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b'), ['🎥-browser']);
    assert.deepEqual(evidence('<img width="390" alt="after" src="https://github.com/user-attachments/assets/0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b" />'), ['📷-browser']);
  });

  it('ignores file names in prose and bot badges', () => {
    assert.deepEqual(labels({ body: '- `public/favicon.png` (64px) and `icon-512.png` are regenerated' }), []);
    assert.deepEqual(labels({ body: '<div><a href="https://cursor.com/agents/x"><picture><source srcset="https://cursor.com/open-in-web-dark.png"><img alt="Open in Web" src="https://cursor.com/open-in-web-light.png"></picture></a></div>' }), []);
    assert.deepEqual(labels({ body: '<sup><a href="https://pullfrog.com"><picture><img src="https://pullfrog.com/logos/frog.png"></picture></a></sup>' }), []);
  });

  it('counts links to media files, e.g. agent artifacts', () => {
    assert.deepEqual(evidence('[typing.webm](https://cursor.com/agents/x/artifacts?path=%2Ftyping.webm)\n[shot](https://cursor.com/agents/x/artifacts?path=%2Fshot.png)'), ['🎥-browser', '📷-browser']);
  });

  it('calls the whole section mobile when it only talks about the phone', () => {
    assert.deepEqual(evidence('On the iPhone:\n\n![after](https://example.test/a.png)'), ['📷-mobile']);
  });

  it('ignores media outside the Evidence section and in the template comment', () => {
    assert.deepEqual(labels({ body: '## Evidence\n<!-- Add 📷-browser: ![x](y.png) -->\n\n## Notes\n![x](https://example.test/a.png)' }), []);
  });
});

describe('run', () => {
  it('adds only labels the repo has, with its spelling', async () => {
    const addLabels = mock.fn();
    const github = {
      paginate: async (method) => method(),
      rest: {
        pulls: {
          get: async () => ({ data: { title: 'fix: x', head: { ref: 'fix/x' }, body: 'https://sentry.io/x/', user: { login: 'TheEmber7' }, labels: [] } }),
          listFiles: () => [{ filename: 'src/a.ts' }],
        },
        issues: { listLabelsForRepo: () => [{ name: 'bug' }], addLabels },
      },
    };
    const core = { info: mock.fn() };
    await run({ github, core, context: { repo: { owner: 'o', repo: 'r' }, payload: { pull_request: { number: 7 } } } });
    assert.deepEqual(addLabels.mock.calls.map((c) => c.arguments), [[{ owner: 'o', repo: 'r', issue_number: 7, labels: ['bug'] }]]);
  });
});
