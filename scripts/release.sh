#!/bin/sh
# Release this package: sh scripts/release.sh [dir]   (dir only in a repository of several packages, as common's packages/<dir>)
# Checks that HEAD is main and that package.json and CHANGELOG.md agree, runs the package's own prerelease script if it has one, then tags and pushes to each address in turn, Codeberg first, stopping at the first refusal. The workflow publishes with the repository's NPM_TOKEN secret.
set -eu
dir="${1:-}"; base="${dir:+packages/$dir/}"
cd "$(git rev-parse --show-toplevel)"
name=$(node -p "require('./${base}package.json').name")
v=$(node -p "require('./${base}package.json').version")
tag="${dir:+$dir-}v$v"
branch=$(git branch --show-current)
[ "$branch" = main ] || { echo "HEAD is on ${branch:-no branch}, not main"; exit 1; }
git diff --quiet && git diff --cached --quiet || { echo "uncommitted changes"; exit 1; }
grep -q "^## $v " "${base}CHANGELOG.md" || { echo "${base}CHANGELOG.md has no heading for $v"; exit 1; }
git rev-parse "$tag" >/dev/null 2>&1 && { echo "tag $tag exists"; exit 1; }
npm view "$name@$v" version >/dev/null 2>&1 && { echo "$name@$v is on npm already"; exit 1; }
(cd "${base:-.}" && npm run prerelease --if-present) || { echo "the package's own prerelease checks failed"; exit 1; }
git tag "$tag"
pushed=0
for url in $(git remote get-url --push --all origin); do
  if git push "$url" HEAD "$tag"; then pushed=$((pushed + 1)); else
    if [ "$pushed" = 0 ]; then git tag -d "$tag" >/dev/null; echo "$url refused: nothing was pushed, and the tag $tag is removed"
    else echo "$url refused after $pushed address(es) took it: the tag $tag stays; once the cause is fixed, git push $url HEAD $tag"; fi
    exit 1
  fi
done
echo "pushed $tag: the workflow publishes $name@$v in a minute or two"
