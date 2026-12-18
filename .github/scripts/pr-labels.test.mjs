// Rules in pr-labels.cjs, checked on hand-built pull requests.
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const { labelsFor, run } = createRequire(import.meta.url)('./pr-labels.cjs');

const labels = (pr) => labelsFor(pr).sort();

describe('type', () => {
  it('reads the conventional-commit prefix', () => {
    expect(labels({ title: 'fix(pwa): keep the tab bar on screen' })).toEqual(['Bug']);
    expect(labels({ title: 'feat: Finances page' })).toEqual(['Feature']);
    expect(labels({ title: 'perf!: faster board load' })).toEqual(['Improvement']);
  });

  it('reads the first word after a ticket id, and the branch', () => {
    expect(labels({ title: 'DEV-12: Fix the badge' })).toEqual(['Bug']);
    expect(labels({ title: 'Hotfix: crash', branch: 'x' })).toEqual(['Bug']);
    expect(labels({ title: 'Checklist header', branch: 'cursor/hotfix-y' })).toEqual(['Bug']);
    expect(labels({ title: 'Checklist header', branch: 'feature/header' })).toEqual(['Feature']);
  });

  it("trusts the title's own prefix over the branch name", () => {
    expect(labels({ title: 'refactor(checklist): review follow-ups', branch: 'fix/dev-342-review-findings' })).toEqual(['Improvement']);
    expect(labels({ title: 'feat: new card', branch: 'theember/fix-cards' })).toEqual(['Feature']);
  });

  it('is not fooled by words that are Object.prototype keys', () => {
    expect(labels({ title: 'constructor cleanup', branch: 'theember/x' })).toEqual([]);
  });

  it('leaves titles it cannot read to Hermes', () => {
    expect(labels({ title: 'DEV-391: Checklist header in one row', branch: 'theember/dev-391-header' })).toEqual([]);
  });
});

describe('documentation', () => {
  it('follows a docs prefix or a docs-only file list', () => {
    expect(labels({ title: 'docs(auth): why the PWA signed people out' })).toEqual(['documentation']);
    expect(labels({ title: 'Notes', files: ['README.md', 'docs/setup.txt'] })).toEqual(['documentation']);
    expect(labels({ title: 'Notes', files: ['README.md', 'src/app.ts'] })).toEqual([]);
  });
});

describe('source', () => {
  it('spots Sentry, v0 and Base44', () => {
    expect(labels({ body: 'From https://sentry.io/issues/1/' })).toEqual(['Sentry']);
    expect(labels({ author: 'v0[bot]' })).toEqual(['v0']);
    expect(labels({ branch: 'base44/update' })).toEqual(['Base44']);
  });
});

describe('evidence', () => {
  const evidence = (section) => labels({ body: `## What changes\nStuff\n\n## Evidence\n${section}\n\n## Checks run\nnpm test` });

  it('labels a screenshot or a video by surface', () => {
    expect(evidence('![after](https://example.test/a.png)')).toEqual(['📷-browser']);
    expect(evidence('Desktop: ![after](https://example.test/a.png)\nPhone: <video src="https://example.test/b.mp4">')).toEqual(['🎥-mobile', '📷-browser']);
  });

  it('treats a bare GitHub upload URL as a video and <img> uploads as screenshots', () => {
    expect(evidence('https://github.com/user-attachments/assets/0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b')).toEqual(['🎥-browser']);
    expect(evidence('<img width="390" alt="after" src="https://github.com/user-attachments/assets/0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b" />')).toEqual(['📷-browser']);
  });

  it('ignores file names in prose and bot badges', () => {
    expect(labels({ body: '- `public/favicon.png` (64px) and `icon-512.png` are regenerated' })).toEqual([]);
    expect(labels({ body: '<div><a href="https://cursor.com/agents/x"><picture><source srcset="https://cursor.com/open-in-web-dark.png"><img alt="Open in Web" src="https://cursor.com/open-in-web-light.png"></picture></a></div>' })).toEqual([]);
    expect(labels({ body: '<sup><a href="https://pullfrog.com"><picture><img src="https://pullfrog.com/logos/frog.png"></picture></a></sup>' })).toEqual([]);
  });

  it('counts links to media files, e.g. agent artifacts', () => {
    expect(evidence('[typing.webm](https://cursor.com/agents/x/artifacts?path=%2Ftyping.webm)\n[shot](https://cursor.com/agents/x/artifacts?path=%2Fshot.png)')).toEqual(['🎥-browser', '📷-browser']);
  });

  it('calls the whole section mobile when it only talks about the phone', () => {
    expect(evidence('On the iPhone:\n\n![after](https://example.test/a.png)')).toEqual(['📷-mobile']);
  });

  it('ignores media outside the Evidence section and in the template comment', () => {
    expect(labels({ body: '## Evidence\n<!-- Add 📷-browser: ![x](y.png) -->\n\n## Notes\n![x](https://example.test/a.png)' })).toEqual([]);
  });
});

describe('run', () => {
  it('adds only labels the repo has, with its spelling', async () => {
    const addLabels = vi.fn();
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
    const core = { info: vi.fn() };
    await run({ github, core, context: { repo: { owner: 'o', repo: 'r' }, payload: { pull_request: { number: 7 } } } });
    expect(addLabels).toHaveBeenCalledWith({ owner: 'o', repo: 'r', issue_number: 7, labels: ['bug'] });
  });
});
