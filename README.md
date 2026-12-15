# iiwish's Homebrew Tap

Homebrew formulae for [DevLemon](https://github.com/iiwish/devlemon) and
[kgdiff](https://github.com/iiwish/kgdiff).

## Installation

```bash
brew install iiwish/tap/devlemon
brew install iiwish/tap/kgdiff
```

## Update

```bash
brew upgrade devlemon
brew upgrade kgdiff
```

## Sync kgdiff

[Sync kgdiff](https://github.com/iiwish/homebrew-tap/actions/workflows/sync-kgdiff.yml)
checks the latest public stable release at 00:17, 06:17, 12:17 and 18:17 UTC. Run it on
`main` from Actions or with `gh workflow run sync-kgdiff.yml -R iiwish/homebrew-tap --ref main`.
Manual runs also test installations when the formula is current unless you clear
`verify_install`. Scheduled checks with no change do not install or commit anything.

Only the version, four GitHub download URLs and SHA-256 values may change. The script
checks the release digests, `sha256.sum` and the published `kgdiff.rb` against the local
formula, and hashes the four archives before an upgrade. The initial 0.12.8 formula is
already in this tap and can be verified without a Ruby asset. A missing asset, changed
Ruby template, downgrade or same-version conflict stops the run; review the release
before retrying. No downloaded Ruby is evaluated by the publisher.

Both macOS and Linux must install the candidate before the tap's own workflow token
can commit `Formula/kgdiff.rb`. No PAT is needed. To test locally without writing,
run `node --test scripts/sync-kgdiff.test.mjs` and `node scripts/sync-kgdiff.mjs` with Node 24.
