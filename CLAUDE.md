# 晃片底片相機

A public web page for phones: photo in, wigglegram out, nothing leaves the phone. Plain files, no build step. Text on the page is Traditional Chinese (Taiwan), short and plain.

It is served by GitHub Pages at https://willywangstudio.github.io/wigglegram/ out of the branch `gh-pages`, which holds nothing but the files of `site/`, each version in a folder of its own as `tests/tree.py` lays them out (`bash tests/publish.sh` puts them there and keeps the last five). GitHub sets no headers: at the first visit the rules stand in `site/index.html` itself, from the second on `site/sw.js` adds those of `vercel.json`, which is kept as their one source (and would do on Vercel).

- Read `ARCHITECTURE.md` before changing anything, above all "The public page: photos stay in the phone".
- After **every** change in `site/` or `vercel.json`: `python3 -I tests/preload.py && python3 -I tests/public.py`. Without it the changed scripts do not run (their hash is in the rules), or nobody who was here before gets the new version (`site/sw.js` takes only what is exactly on its list).
- Never loosen the rules to get something working. No address of another host, no analytics, no remote fonts or scripts, no key.
- Tests: `bash tests/all.sh names`, then the names of the part that was changed (`bash tests/all.sh list`). For the promises about photos: `private-…`, `offline-…`, `gone-…`, `inapp`, each also with `PAGES=/wigglegram` in front, which serves as GitHub Pages does. For text on a picture: `words-…` (`words-set` after every change of a layout or a font). They need Playwright with Chromium and ffmpeg, those with `-wk` in the name also WebKitGTK (`webkit2gtk-driver`, `xvfb`). After an update: `node tests/address.mjs https://willywangstudio.github.io/wigglegram/`.
- `.github/workflows/iphone.yml` runs by itself when `site/` has changed on `main`: it waits until the new version is online, opens it in the Safari of simulated iPhones, from the photo to the video, with a driver and with a finger on the glass (`tests/touch`: the phone's own list of photos, keyboard and share sheet), and leaves what came out (texts, pictures, times) in the branch `checks`, always only the last time. It never ends in red, so read it: every `.txt` there ends in `all right` or `exit 0`.
- The page lies in a folder, not at the top of its address: addresses inside of it have no leading `/` (only `site/404.html` names the folder).
- Every site of this account at GitHub Pages is one and the same origin to a browser, and could read what this page keeps. So put no other page there that takes in anything of others.
- `claude/` holds what only the private version inside Claude has; `claude/build.py` makes that version out of this project. Change things here, never in what it writes.
- This repository is public. No photos of people, no names, mail addresses, keys or private links in it.
