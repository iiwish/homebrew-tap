import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { candidate, requestOptions } from './sync-kgdiff.mjs';

test('the workflow token stays on the exact metadata endpoint, never a redirect or asset', () => {
  const api = 'https://api.github.com/repos/iiwish/kgdiff/releases/latest';
  const opts = requestOptions(api, 'test-only');
  assert.equal(opts.headers.Authorization, 'Bearer test-only');
  assert.equal(opts.redirect, 'error');
  assert(!requestOptions(api).headers.Authorization);
  for (const url of [
    api + '/other',
    'https://github.com/iiwish/kgdiff/releases/download/v0.12.8/sha256.sum',
  ]) {
    assert(!requestOptions(url, 'test-only').headers.Authorization);
  }
});

const current = readFileSync(new URL('../Formula/kgdiff.rb', import.meta.url), 'utf8');
const previous = current.match(/^  version "([^"]+)"$/m)[1];
const [major, minor, patch] = previous.split('.').map(Number);
const newer = `${major}.${minor}.${patch + 1}`;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

function fixture(version = newer) {
  const release = { tag_name: `v${version}`, draft: false, prerelease: false, assets: [] };
  const downloads = new Map();
  const read = (url) => downloads.get(url);
  const add = (name, text) => {
    const url = `https://github.com/iiwish/kgdiff/releases/download/v${version}/${name}`;
    const bytes = Buffer.from(text);
    downloads.set(url, bytes);
    release.assets.push({
      name,
      browser_download_url: url,
      state: 'uploaded',
      digest: `sha256:${sha(bytes)}`,
    });
  };
  let formula = current.replaceAll(previous, version);
  const sums = [];
  for (const [, name, oldHash] of current.matchAll(
    /\/(kgdiff-[^/"]+\.tar\.xz)"\s+sha256 "(.*?)"/g,
  )) {
    const body = `archive ${name} version ${version}`;
    add(name, body);
    formula = formula.replace(oldHash, sha(body));
    sums.push(`${sha(body)} *${name}`);
  }
  add('sha256.sum', sums.join('\n'));
  add('kgdiff.rb', formula);
  return { release, read, formula, add, downloads };
}

test('a verified upgrade changes only the approved fields and is idempotent', async () => {
  const { release, read, formula } = fixture();
  const first = await candidate(current, release, read);
  assert.equal(first.changed, true);
  assert.equal(first.next, formula);
  assert.equal(first.digest, sha(formula));
  const second = await candidate(first.next, release, read);
  assert(!second.changed);
  assert.equal(second.digest, first.digest);
});

test('the initial 0.12.8 release needs no upstream Ruby, but newer versions do', async () => {
  const initial = fixture('0.12.8');
  initial.release.assets.pop();
  assert(!(await candidate(initial.formula, initial.release, initial.read)).changed);
  const { release, read } = fixture();
  release.assets.pop();
  await assert.rejects(candidate(current, release, read), /Missing or incomplete kgdiff.rb/);
});

test('a release cannot supply Ruby code, even with a matching asset digest', async () => {
  const { release, read, formula, add } = fixture();
  release.assets.pop();
  add('kgdiff.rb', formula + '\nputs "unexpected"\n');
  await assert.rejects(candidate(current, release, read), /outside the permitted fields/);
});

test('rejects incomplete releases, wrong hosts, duplicate assets and changed bytes', async () => {
  const { release, read, downloads } = fixture();
  const archive = release.assets[0];
  archive.state = 'starter';
  await assert.rejects(candidate(current, release, read), /incomplete/);
  archive.state = 'uploaded';
  const url = archive.browser_download_url;
  archive.browser_download_url = 'https://other.example/file';
  await assert.rejects(candidate(current, release, read));
  archive.browser_download_url = url;
  release.assets.push(archive);
  await assert.rejects(candidate(current, release, read), /Duplicate/);
  release.assets.pop();
  downloads.set(url, Buffer.from('different archive'));
  await assert.rejects(candidate(current, release, read), /Bad digest/);
});

test('refuses drafts, prereleases, malformed versions, rollback and same-tag changes', async () => {
  const { release, read, formula } = fixture();
  for (const change of [
    { draft: true },
    { prerelease: true },
    { tag_name: 'v1.1.0-rc.1' },
    { tag_name: 'v1.1.0/path' },
  ]) {
    await assert.rejects(candidate(current, { ...release, ...change }, read));
  }
  await assert.rejects(candidate(formula, fixture(previous).release, read), /downgrade/);
  const same = fixture(previous);
  await assert.rejects(candidate(current, same.release, same.read), /Conflicting/);
});

test('rejects an inconsistent manifest even when its own digest matches', async () => {
  const { release, read, add } = fixture();
  release.assets = release.assets.filter((a) => a.name !== 'sha256.sum');
  add('sha256.sum', 'not a matching checksum');
  await assert.rejects(candidate(current, release, read), /Invalid sha256.sum/);
});
