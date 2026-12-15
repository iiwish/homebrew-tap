// Read public kgdiff releases. Only version, URL and hash fields in the reviewed
// local formula may change; never execute a downloaded Ruby program.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = 'iiwish/kgdiff';
const latest = `https://api.github.com/repos/${repository}/releases/latest`;
const targets = [
  'aarch64-apple-darwin',
  'x86_64-apple-darwin',
  'aarch64-unknown-linux-gnu',
  'x86_64-unknown-linux-gnu',
];
const formulaPath = new URL('../Formula/kgdiff.rb', import.meta.url);
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const base = (version) => `https://github.com/${repository}/releases/download/v${version}/`;

// Authenticate only the API lookup. Release assets redirect to public download hosts.
export function requestOptions(url, token) {
  const headers = { 'User-Agent': 'iiwish-homebrew-tap' };
  if (url !== latest) return { headers };
  headers.Accept = 'application/vnd.github+json';
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers, redirect: 'error' };
}

async function download(url, limit) {
  const response = await fetch(url, {
    ...requestOptions(url, process.env.GH_TOKEN),
    signal: AbortSignal.timeout(60000),
  });
  assert(
    response.ok,
    `${url}: HTTP ${response.status}; rate limit remaining: ${response.headers.get('x-ratelimit-remaining') ?? 'unknown'}`,
  );
  assert(Number(response.headers.get('content-length')) <= limit, 'Oversized download');
  const bytes = Buffer.from(await response.arrayBuffer());
  assert(bytes.length && bytes.length <= limit, 'Unexpected download size');
  return bytes;
}

export async function candidate(current, release, read = download) {
  assert(release.draft === false && release.prerelease === false, 'Expected a stable release');
  const version = release.tag_name.slice(1);
  assert(release.tag_name === `v${version}` && stable.test(version), 'Invalid stable tag');
  const previous = current.match(/^  version "([^"]+)"$/m)?.[1];
  assert(previous && stable.test(previous), 'Invalid installed formula version');
  assert(previous.localeCompare(version, 'en', { numeric: true }) <= 0, 'Refusing downgrade');

  const assets = new Map(release.assets.map((a) => [a.name, a]));
  assert.equal(assets.size, release.assets.length, 'Duplicate release asset');
  function asset(name) {
    const a = assets.get(name);
    assert(a && a.state === 'uploaded', `Missing or incomplete ${name}`);
    assert.equal(a.browser_download_url, base(version) + name);
    assert.match(a.digest, /^sha256:[0-9a-f]{64}$/);
    return a;
  }
  async function checked(name, limit = 65536) {
    const a = asset(name);
    const bytes = await read(a.browser_download_url, limit);
    assert.equal(`sha256:${sha(bytes)}`, a.digest, `Bad digest: ${name}`);
    return bytes;
  }

  const sums = (await checked('sha256.sum')).toString().trim().split(/\r?\n/);
  let next = current.replace(`version "${previous}"`, `version "${version}"`);
  for (const target of targets) {
    const name = `kgdiff-${target}.tar.xz`;
    const hash = asset(name).digest.slice(7);
    const lines = sums.filter((line) => line.endsWith(` *${name}`));
    assert.deepEqual(lines, [`${hash} *${name}`], `Invalid sha256.sum entry: ${name}`);
    const oldURL = `url "${base(previous)}${name}"`;
    const parts = next.split(oldURL);
    assert.equal(parts.length, 2, `Unexpected URL or target: ${name}`);
    assert.match(parts[1], /^\n      sha256 "[a-f0-9]{64}"/);
    const metadata = parts[1].replace(/^(\n      sha256 )"[a-f0-9]{64}"/, `$1"${hash}"`);
    next = `${parts[0]}url "${base(version)}${name}"${metadata}`;
  }

  // 0.12.8 is the bootstrap release. Its reviewed formula lives only in this tap.
  if (version !== '0.12.8' || previous !== version || assets.has('kgdiff.rb')) {
    const upstream = await checked('kgdiff.rb');
    assert(upstream.equals(Buffer.from(next)), 'Formula differs outside the permitted fields');
  }
  if (version === previous) {
    assert.equal(next, current, 'Conflicting checksums for an existing version');
  } else {
    for (const target of targets) await checked(`kgdiff-${target}.tar.xz`, 64 * 1024 * 1024);
  }
  return { version, next, digest: sha(next), changed: next !== current };
}

async function main() {
  const current = readFileSync(formulaPath, 'utf8');
  const release = JSON.parse(await download(latest, 1024 * 1024));
  const { version, next, digest, changed } = await candidate(current, release);
  const expected = process.env.EXPECTED_DIGEST;
  if (expected) assert.equal(digest, expected, 'Release changed after planning; retry sync');
  if (process.argv.includes('--write') && changed) {
    assert(expected, 'No approved candidate digest');
    writeFileSync(formulaPath, next);
  }
  console.log(`kgdiff ${version}: ${changed ? 'update' : 'already current'}; sha256 ${digest}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `version=${version}\ndigest=${digest}\nchanged=${changed}\n`,
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
