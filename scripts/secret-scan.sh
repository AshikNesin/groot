#!/usr/bin/env bash
# Scans the commits a CI event adds for secrets, and locally the branch plus
# everything not committed yet. A push that creates a branch has an all-zero
# base, and a force-push has a base CI never fetched: both fall back to
# origin/main, so the scan never covers zero commits.
#
# Always runs the pinned gitleaks, so a local pass and a CI pass mean the same.
# Exit: 0 = clean, 75 = not scanned (no gitleaks for this machine), other = failed.
#
# Usage: [SECRET_SCAN_BASE=<commit>] scripts/secret-scan.sh
set -euo pipefail

without_gitleaks() {
  echo "Nothing was scanned. $1" >&2
  exit 75
}

version=8.30.1
# From gitleaks_<version>_checksums.txt of the release.
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) platform=linux_x64 sha256=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
  Linux-aarch64) platform=linux_arm64 sha256=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080 ;;
  Darwin-x86_64) platform=darwin_x64 sha256=dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709 ;;
  Darwin-arm64) platform=darwin_arm64 sha256=b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
  *) without_gitleaks "No pinned gitleaks for $(uname -sm): add its checksum to scripts/secret-scan.sh." ;;
esac

cleanup_paths=()
cleanup() { rm -rf "${cleanup_paths[@]}"; }
trap cleanup EXIT

repo_root=$(pwd)
cache=node_modules/.cache/gitleaks-$version
gitleaks="$repo_root/$cache/gitleaks"
if [ ! -x "$gitleaks" ]; then
  download=$(mktemp -d)
  cleanup_paths+=("$download")
  asset=gitleaks_${version}_$platform.tar.gz
  url=https://github.com/gitleaks/gitleaks/releases/download/v$version/$asset
  # github.com release-asset downloads 504 at the CDN edge at times (seen
  # repeatedly 2026-11-08); gh (api.github.com) reaches the same asset over
  # different routing. Either way the sha256 pin still gates what runs, so the
  # fallback cannot serve tampered bits.
  if ! curl -fsSL --connect-timeout 10 --retry 3 --retry-all-errors --retry-delay 2 -o "$download/$asset" "$url"; then
    echo "curl failed for $url, falling back to gh release download"
    gh release download "v$version" -R gitleaks/gitleaks -p "$asset" -D "$download" ||
      without_gitleaks "Could not download $url."
  fi
  sha256sum=$(command -v sha256sum || echo "shasum -a 256")
  echo "$sha256  $download/$asset" | $sha256sum -c -
  tar -xzf "$download/$asset" -C "$download" gitleaks
  mkdir -p "$cache"
  mv "$download/gitleaks" "$gitleaks"
fi

base=${SECRET_SCAN_BASE:-origin/main}
head=$(node -e 'import("./scripts/lib/working-tree.mjs").then((m) => console.log(m.workingTreeCommit()))')

if git rev-parse --verify --quiet "$base^{commit}" >/dev/null; then
  range="$base..$head"
else
  echo "Base '$base' is not a commit in this checkout, so scanning origin/main..HEAD."
  base=$(node -e 'import("./scripts/lib/merge-base.mjs").then((m) => console.log(m.mergeBase("origin/main")))')
  range="$base..$head"
fi

count=$(git rev-list --count "$range")
if [ "$count" -eq 0 ]; then
  echo "$range adds no commits, so scanning HEAD alone."
  range="-1 $head"
fi

echo "Scanning $range"
"$gitleaks" git --config .gitleaks.toml --redact --verbose --no-banner --log-opts="$range"

# The commit range covers what this push adds. Scan the whole working tree too,
# so a credential that was already in the checkout (or in an old commit) is
# caught by the same gate. Export the commit git would make now (`$head`) rather
# than scanning the directory, so git-ignored local files such as `.env` or
# `.dev.vars` stay out of it.
echo "Scanning the working tree"
tree=$(mktemp -d)
cleanup_paths+=("$tree")
git archive "$head" | tar -x -C "$tree"
# Run from inside the exported tree so report paths are relative to it and the
# config's path allowlists match as they do for the git scan.
(cd "$tree" && "$gitleaks" dir --config "$repo_root/.gitleaks.toml" --redact --verbose --no-banner .)
