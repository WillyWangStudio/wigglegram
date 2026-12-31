## The account inside claude.ai (js/store.js, js/cloud.js)
- `claude.hot.ready(f)` calls `f({})` on a first visit, not `f(null)`. Do not return the promise of `start()` to it: claude.ai covers the page until
  it settles.
- Any call can be refused for a moment. The first read is asked again (`patient`), documents are written again after 1, 2, 4 … s (`push`), a work
  waits in `late` and is sent again with the next change, when the net is back or after a while (`settle`). A visit that starts without a net asks
  again in the background (`connectCloud`). None of them ever gives up while the page is open: the pauses only grow. A work that was refused because the account is full waits in `full` until something
  has been deleted.
- **Every finished shot goes to the account by itself**, also one that gets ready while another work lies on the light table. `node tests/safe.mjs` holds this and all the other ways to lose something.
- **The account answers a second or two after the page is there**, and in the Claude app the browser has kept nothing. So what this visit sets before that (`since` in store.js) is laid on top of what the account
  knows, and never the other way round: a page opened with the key of a film gets that film and keeps the frame, rhythm and date that were set up for the next shot (`shoot.reload()`). Whether works go to the account is
  asked only when the account has said that it was not answered before (`works.known()`). `node tests/setup.mjs`.
- Each row and each work in the browser has `at`, the time of its last change: the newer one wins, on both sides (`sync`, `list`, `load`).
- **The page may be open twice** (the app and Safari, or the phone and a computer), and a document can only be written as a whole. So every setting is a document of its own (`set-<key>`: `{ kind: 'set', key, v, at }`), as every
  own film is: what one page writes cannot touch what the other one has set. The browser keeps `due`: which settings the account does not have yet, and since when. Only those are ever sent. What was set a moment ago goes at
  once; what had to wait (no net, an earlier visit) asks the account first, and the later one counts. 3 s after writing the page looks once more, in case an older write of the other page came in behind it. A page that comes back
  on screen reads them all (`settings.look()`), and `settings.onChange()` tells the screens. (One document with a time for each setting was tried first. With a computer on which the page stays open, every second story
  of the simulation lost something: the page that writes asks first, and the other one writes in between.) The one document of the versions before, `settings`, stays where it is and counts for what has no document of its own.
- **Before a photo goes to the account the switch is asked for once more** (`heed()` in store.js): it may have been turned off on another page a moment ago, or since the last visit, and the list of settings may not have come yet. No answer: no photo.
  Every photo asks when it is its own turn, not when it is put in line, and an answer that took more than ten seconds is asked for again. A no counts for what waits and for what is just being sent: an upload cannot be called back, so its file is deleted
  as soon as it has come, and no row is written. Then nothing waits any more either (`unwant()` takes the marks `owed` off), so a yes on a later day sends nothing old without a question.
- **A yes is about what is shot from then on, on the phone on which it was said.** When it comes from another page, the older works of this browser stay where they are, and the roll says that they are not stored yet. Only where the browser keeps nothing
  what this visit has made goes along (`want()`). A yes out of the storage of the first versions, which had one time for all settings, is never sent: it could be older than a no.
- **A work that has been in the account bears `up`.** When it is not there any more it was deleted on another phone: it is never sent again, and the roll says 帳號裡已經刪了. It is not taken away here by itself, for nobody knows whether the account has said everything.
  What is deleted while the account does not answer is written down (`still()`, `hp.gone`) until it is deleted there too, also in a later visit.
- **Answers that come late count** (`patient()`): after 15 s it is asked once more, and whichever comes first is taken. What hangs because iOS has put the page to sleep gets five seconds more when the page is back (`hanging`).
- `node tests/stories.mjs` (settings) and `node tests/lives.mjs` (works) play hundreds of random stories of several pages with one account on the real store.js and cloud.js, on a clock of its own and without a browser (`tests/world.mjs`): a slow net, none, a full
  account, iOS stopping the page, the page closed in the middle of it. Each has its special cases too, one for every fault that was found. `node tests/two.mjs <photo>` shows some of them on the screen.
- From the second visit on, an old work is only in the account there. What this visit has changed counts at once (`newest`), what it has deleted is
  gone at once (`dead`), although the account hears of it some seconds later.
- **Deleting several works takes longer than the page may live.** So each row is marked at once (`gone: true`), and a marked row is shown nowhere. Then the files go, and the row last, so that a refused delete leaves a handle to try again. Whichever page
  comes next does the rest (`marked()`, `tidy()` in cloud.js).
- **No file without a row.** Nobody could see such a file, or delete it. The row is written after the files; when the net goes away in between, the next try takes the files that are there (`ready`). A small picture that has been replaced stays named in
  the row (`drop`) until it is deleted, one whose row did not come is noted (`stray`), and one that nobody needs is deleted, now or later (`trash`, `sweep()`). What is left is an upload that was cut off because the page was closed in the middle of it:
  nothing on the page can know of that file, and it is not looked for, since a file of unknown origin is never deleted.
- **What another page has changed since counts.** Before a new small picture is written the row is read again when that took long, and `read()` in cloud.js asks again when the answer came out of a store of the browser or took more than ten seconds (a phone that slept in the middle of it). An old copy is never believed, however often it comes: then the change waits and is tried again.
  A row has 140 s to get there: whoever gives up earlier sends an older state behind a newer one. After a sleep the page looks whether the row says it already (`write()`), so what comes next does not wait for an answer that is lost. The mark for deletion is merged into the row (`update`), it never writes the row as it was. A small picture that shows an older state than its work (`dated` in store.js) is not sent; the row (and the copy in the browser) then bears `still`, and the light table makes a new one when the work is opened. One that has lost its
  place in the row to that of another page is sent once more, for nobody can say whether its file is still there. A file that the account did not let go is tried again by itself, with growing pauses (`sweep()`). What another visit has left to be deleted is taken on once (`chores` in store.js): the roll reads the list again after each upload, and each reading would start the next one.
- **A no counts by the order of the questions** (`asked` in store.js), not by the clocks: those of two devices are never the same, and an old answer may come late.
- **Limits.** claude.ai answers an upload that got stuck after 4.5 minutes and everything else after 2.2, so an upload is given 285 s here: whoever gives up earlier sends a slow one twice. One that is stuck does not hold up the others.
- At most 12 frames of a clip go there (`thin` in cloud.js): the ones on the table now, evenly spread if they are more, and then those between them. So the next visit shows the same part of the sweep, and
  eight lenses are still eight pictures.
- **The roll opens with what is known already** (`list(near)`) and asks the account behind that. What is under the finger does not move when the answer comes.

