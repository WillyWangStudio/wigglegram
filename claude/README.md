# The private version

The same page as an artifact inside Claude, private to its owner: there works can also be kept in the person's own account, and a widget on the iPhone opens it. It is made out of this project, so nothing is changed twice.

- `python3 -I claude/build.py <new folder>` writes the whole project of that version: `site/` with the full `js/cloud.js`, `tests/` with those of the account, `widget/`, `ARCHITECTURE.md` with the chapter on the account (`account.md`). `bash tests/all.sh` in there runs all tests.
- What belongs to one person is not here, because this repository is public: the address of the artifact, and the ids of the four files in which it keeps the numbers of the depth network. They stand in `claude/ids.json` (see `ids.example.json`), which git leaves alone. The live artifact itself names them: `js/home.js` and `js/depth/numbers.js`.
- To bring the artifact up to date: list its files, compare them with `<new folder>/site`, send the changed ones as a new version of the same artifact. Leave out what only a public address has: `404.html`, `app.webmanifest`, `share.jpg`, `sw.js`, `icons/`, `store/`. Who can see it is the owner's business, and so are the works, films and settings in its database.
- `widget/` is the widget's code; `@HOME@` in it stands for the address of the artifact, and `build.py` puts it in.
