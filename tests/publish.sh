#!/bin/bash
# Puts site/ at the address: GitHub Pages serves the branch gh-pages, and this gives it one more commit. bash tests/publish.sh ["what is new"]
# It lies there as tests/tree.py lays it out, each version in a folder of its own. The folders of the last four versions before this one stay: a page that somebody has open, or that a browser still remembers for ten minutes, goes on with its own files.
set -e; cd "$(dirname "$0")/.."; python3 -I tests/preload.py check; python3 -I tests/public.py check
left=$(git status --porcelain -unormal --ignored -- site vercel.json tests/tree.py); [ -z "$left" ] || { echo "there are changes that are not committed yet:"; echo "$left"; exit 1; } # also a file that git does not know: all that lies in site/ goes online, and stays in the history
git fetch -q origin gh-pages:refs/remotes/origin/gh-pages 2>/dev/null || true; old=$(git rev-parse -q --verify refs/remotes/origin/gh-pages || true); name() { sed -n 's/.*<meta name="version" content="\([0-9a-f]*\)">.*/\1/p'; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT; now=$(python3 -I tests/tree.py "$work/site"); now=${now%% *}; export GIT_INDEX_FILE=$work/index; git --work-tree="$work/site" add -Af .
kept=" $now "; for c in ${old:+$(git rev-list --first-parent -n 60 "$old")}; do [ "$(wc -w <<< "$kept")" -ge 5 ] && break; v=$(git show "$c:index.html" | name); [ -n "$v" ] && [[ "$kept" != *" $v "* ]] && git rev-parse -q --verify "$c:v/$v" >/dev/null && git read-tree --prefix="v/$v/" "$c:v/$v" && kept="$kept$v "; done
for f in ${old:+$(git ls-tree -r --name-only "$old" -- type js/depth)}; do [ "$(git rev-parse -q --verify ":$f")" = "$(git rev-parse "$old:$f")" ] || { echo "$f is not what it was, and older versions still ask for it: the new one needs a name of its own, and the old file stays"; exit 1; }; done
tree=$(git write-tree); unset GIT_INDEX_FILE; if [ -n "$old" ] && [ "$(git rev-parse "$old^{tree}")" = "$tree" ]; then echo "nothing new"; exit 0; fi
new=$(git commit-tree "$tree" ${old:+-p "$old"} -m "${1:-The site as of $(git rev-parse --short HEAD)}"); git push origin "$new:refs/heads/gh-pages"; echo "gh-pages is $new, with the versions$kept"
