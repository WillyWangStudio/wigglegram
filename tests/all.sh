#!/bin/bash
# Every test, one after the other (N=2: two at a time), each with a log of its own: bash tests/all.sh [names …]     bash tests/all.sh list
# PAGES=/wigglegram in front: the page is served as GitHub Pages does it, for those that go by tests/host.mjs. The tests of the account need the project that claude/build.py writes; where they are missing they are left out.
# What stands behind a name is what the test is called with; the pictures come from tests/pictures.sh. On a busy computer a test can fail for want of time alone: run that one again by itself before you believe it.
cd "$(dirname "$0")/.." || exit 1; export SCRATCH=${SCRATCH:-/tmp/huangpian}; D=$SCRATCH/pics O=${O:-$SCRATCH/out}; export O D CAM=$D/cam.mjpeg
export GALLIUM_OVERRIDE_CPU_CAPS=avx # the computers of cloud sessions name instructions that they do not have: without this the painting in software dies, and WebKit with it
P=$D/v0.jpg,$D/v2.jpg,$D/v4.jpg P4=$D/s0.jpg,$D/s1.jpg,$D/s2.jpg,$D/s3.jpg T=$D/t0.jpg,$D/t1.jpg,$D/t2.jpg F=$D/v2.jpg C=$D/clip.mp4 B=$D/v0.jpg,$D/v3.jpg
[ -e "${SEQ:-$SCRATCH/scene}/seq_B/gt.json" ] && scene=1 # rendered sweeps, see research/scene
run() { local tag=$1 t0=$SECONDS; [[ $tag = ways-* ]] && unset PAGES # they set by themselves what the host sends
  [ -e "$2" ] || exit 0; shift; timeout ${LIMIT:-420} node "$@" > $O/$tag.log 2>&1; echo "exit $? ($((SECONDS-t0)) s)" >> $O/$tag.log; printf '%s %s\n' "$tag" "$(tail -1 $O/$tag.log)"; }; export -f run
all() { cat <<L
names tests/names.mjs
${scene:+photos tests/photos.mjs}
steps tests/steps.mjs
then tests/then.mjs
hdr tests/hdr.mjs
film tests/film.mjs
pivot tests/pivot.mjs
kernels tests/kernels.mjs
fails tests/fails.mjs $O/fails
first tests/first.mjs $O/first
open tests/open.mjs $F
widget tests/widget.mjs $O/widget
own tests/own.mjs $O/own $C
walk tests/walk.mjs $O/walk $C
single tests/single.mjs $O/single $F
roll tests/roll.mjs $D/v1.jpg
light tests/light.mjs $D/v1.jpg
live tests/live.mjs $O/live $CAM
lie-side tests/lie.mjs $O/lie $CAM side,left
lie-over tests/lie.mjs $O/lie $CAM over,right,wall,cut
lie-not tests/lie.mjs $O/lie $CAM refuse,late,slow,off
turn-one tests/turn.mjs $O/turn1 $F
turn-one-wk tests/turn.mjs $O/turn2 $F webkit
turn-set tests/turn.mjs $O/turn3 $P4
turn-set-wk tests/turn.mjs $O/turn4 $P4 webkit
lowpower tests/lowpower.mjs $O/lowpower
tray tests/tray.mjs $O/tray $P4
tabs tests/tabs.mjs $O/tabs $P
tabs-wk tests/tabs.mjs $O/tabsw $P webkit
manners tests/manners.mjs $O/manners $C $P4
export tests/export.mjs $O/export $C
exportset tests/flow.mjs $O/flow 多張 $P4
formats tests/formats.mjs $O/formats $C $D/rot.mov $D/vfr.mov
smaller tests/smaller.mjs $O/smaller $P
many tests/many.mjs $O/many $P4 $D/odd.jpg
again tests/again.mjs $O/again $P4 $D/odd.jpg $C
save tests/save.mjs $O/save $C $P4
clip tests/clip.mjs $O/clip $C
late tests/late.mjs $C
late-wk tests/late.mjs $C webkit
away tests/away.mjs $O/away $P4
dead tests/dead.mjs $P4
bare tests/bare.mjs $D/v0.jpg
stamp tests/stamp.mjs $O/stamp $F
tried tests/tried.mjs $O/tried $B
older tests/older.mjs $O/older $B
crop tests/crop.mjs $O/crop1 $D/tall.jpg
crop-wk tests/crop.mjs $O/crop2 $D/tall.jpg webkit
crop-set tests/crop.mjs $O/crop3 $T
crop-set-wk tests/crop.mjs $O/crop4 $T webkit
webkit-live tests/webkit-live.mjs $O/wk0
webkit-clip tests/webkit.mjs $O/wk1 影片 $C 影片
webkit-photos tests/webkit.mjs $O/wk2 多張 $P4 GIF
webkit-roll tests/webkit-roll.mjs $O/wk3 $C
webkit-one tests/webkit.mjs $O/wk4 單張 $F 照片
dials-one tests/dials.mjs $O/dials1 $F - - - holiday
dials-none tests/dials.mjs $O/dials2 $F - - - none
dials-push tests/dials.mjs $O/dials3 $F - - - push
dials-clip tests/dials.mjs $O/dials4 - $C - - mint
dials-photos tests/dials.mjs $O/dials5 - - $P4 - lamp
dials-wk tests/dials.mjs $O/dials6 $F - - webkit holiday
infile-mp4 tests/infile.mjs $O/infile1 $F holiday mp4
infile-gif tests/infile.mjs $O/infile2 $D/v1.jpg push gif
weak-1 tests/weak.mjs $F 1/3
weak-2 tests/weak.mjs $F 2/3
weak-3 tests/weak.mjs $F 3/3
weak-20 tests/weak.mjs $F holiday,push,shade,mint,ccd .2
weak-plain tests/weak.mjs $F holiday,push,shade,ccd 1 plain
finger-1 tests/finger.mjs $F 200 1/2
finger-2 tests/finger.mjs $F 200 2/2
soft tests/soft.mjs $F
reach tests/reach.mjs 2
words-set tests/words.mjs $O/words0 set -
words-set-wk tests/words.mjs $O/words0w set - webkit
words-look tests/words.mjs $O/words1 look $F
words-look-wk tests/words.mjs $O/words1w look $F webkit
words-turn tests/words.mjs $O/words2 turn $F
words-turn-wk tests/words.mjs $O/words2w turn $F webkit
words-type tests/words.mjs $O/words3 type $F
words-type-wk tests/words.mjs $O/words3w type $F webkit
words-glass tests/words.mjs $O/words10 glass $F
words-file tests/words.mjs $O/words4 file $F
words-file-wk tests/words.mjs $O/words4w file $F webkit
words-kept tests/words.mjs $O/words5 kept $F
words-kept-wk tests/words.mjs $O/words5w kept $F webkit
words-gone tests/words.mjs $O/words8 gone $D/v2.jpg,$D/v4.jpg
words-care tests/words.mjs $O/words9 care $D/v2.jpg,$D/v4.jpg
words-care-wk tests/words.mjs $O/words9w care $D/v2.jpg,$D/v4.jpg webkit
words-away tests/words.mjs $O/words6 away $F
words-away-wk tests/words.mjs $O/words6w away $F webkit
words-several tests/words.mjs $O/words7 several $P4,$C
words-several-wk tests/words.mjs $O/words7w several $P4,$C webkit
inapp tests/inapp.mjs $O/inapp
install-card tests/install.mjs $O/install cards
install-steps tests/install.mjs $O/install steps
install-says tests/install.mjs $O/install says
install-odd tests/install.mjs $O/install odd
install-curtain tests/install.mjs $O/install curtain
install-tap tests/install.mjs $O/install android
install-friend tests/install.mjs $O/install friend
install-back tests/install.mjs $O/install back
install-chrome tests/install.mjs $O/install chrome
private-one tests/privacy.mjs $O/pv1 one $F
private-one-wk tests/privacy.mjs $O/pv2 one $F webkit
private-many tests/privacy.mjs $O/pv3 many $P
private-many-wk tests/privacy.mjs $O/pv4 many $P webkit
private-clip tests/privacy.mjs $O/pv5 clip $C
private-sweep tests/privacy.mjs $O/pv6 sweep $CAM
private-camera tests/privacy.mjs $O/pv7 camera $CAM
private-tries tests/privacy.mjs $O/pv8 tries $F
private-tries-wk tests/privacy.mjs $O/pv9 tries $F webkit
private-none tests/privacy.mjs $O/pv10 none $F
private-none-wk tests/privacy.mjs $O/pv11 none $F webkit
private-delete tests/privacy.mjs $O/pv12 delete $F
private-delete-wk tests/privacy.mjs $O/pv13 delete $F webkit
private-lures tests/privacy.mjs $O/pv14 lures $D/v1.jpg,$C
private-lures-wk tests/privacy.mjs $O/pv15 lures $D/v1.jpg,$C webkit
offline-away tests/offline.mjs $O/off1 away $P
offline-away-wk tests/offline.mjs $O/off2 away $P webkit
offline-new tests/offline.mjs $O/off3 new $P
offline-new-wk tests/offline.mjs $O/off4 new $P webkit
offline-broken tests/offline.mjs $O/off5 broken $P
offline-broken-wk tests/offline.mjs $O/off6 broken $P webkit
offline-blind tests/offline.mjs $O/off7 blind $P
offline-blind-wk tests/offline.mjs $O/off8 blind $P webkit
offline-wrong tests/offline.mjs $O/off9 wrong $D/v0.jpg
offline-wrong-wk tests/offline.mjs $O/off10 wrong $D/v0.jpg webkit
offline-lost tests/offline.mjs $O/off11 lost $D/v0.jpg
offline-lost-wk tests/offline.mjs $O/off12 lost $D/v0.jpg webkit
offline-mixed tests/offline.mjs $O/off13 mixed $D/v0.jpg
offline-mixed-wk tests/offline.mjs $O/off14 mixed $D/v0.jpg webkit
mix-1 tests/mix.mjs 1 60
mix-2 tests/mix.mjs 2 60 full
mix-3 tests/mix.mjs 3 60 full over
mix-4 tests/mix.mjs 4 60 small over
gone-off tests/gone.mjs $O/gone1 off $P
gone-off-wk tests/gone.mjs $O/gone2 off $P webkit
gone-tabs tests/gone.mjs $O/gone3 tabs $P
gone-back tests/gone.mjs $O/gone4 back $P
gone-disk tests/gone.mjs $O/gone5 disk $F
gone-again tests/gone.mjs $O/gone6 again $F
gone-again-wk tests/gone.mjs $O/gone7 again $F webkit
gone-print tests/gone.mjs $O/gone8 print $C
gone-print-wk tests/gone.mjs $O/gone9 print $C webkit
gone-away tests/gone.mjs $O/gone10 away $F,$C
gone-away-wk tests/gone.mjs $O/gone11 away $F,$C webkit
gone-locked-wk tests/gone.mjs $O/gone12 locked $D/v0.jpg webkit
ways-host tests/ways.mjs $O/ways1 rules host
ways-worker tests/ways.mjs $O/ways2 rules worker
ways-bare tests/ways.mjs $O/ways3 bare
ways-control tests/ways.mjs $O/ways4 control
ways-wk tests/ways.mjs $O/ways5 webkit
pace tests/pace.mjs $O/pace $D/v1.jpg $P4
links tests/links.mjs $O/links
cloud tests/cloud.mjs $O/cloud $C
setup tests/setup.mjs $O/setup $P
behind tests/behind.mjs $P4
framed tests/framed.mjs $F
slow tests/slow.mjs $D/p12.jpg $D/p24.jpg $D/p48.jpg
safe-1 tests/safe.mjs $B $C "another work|on the light table|cannot be read|is full"
safe-2 tests/safe.mjs $B $C "own film|net is slow|a clip"
stories-1 tests/stories.mjs 60 1
stories-2 tests/stories.mjs 60 5001
lives-1 tests/lives.mjs 25 1
lives-2 tests/lives.mjs 60 7001 "all of it"
two-1 tests/two.mjs $F "another film|same time|back on the screen|no net"
two-2 tests/two.mjs $F "ended without|storage of|nothing to say|how long"
two-3 tests/two.mjs $F "a yes in|deleted on|a full account"
two-4 tests/two.mjs $F "deleted while|deleted, and the page|a no takes"
two-5 tests/two.mjs $F "on the screen:" $O
L
}
[ "$1" = list ] && { all | sed "s#$D/#pics/#g; s#$O#out#g"; exit; }
only=" $* "; mkdir -p $O; [ $# = 0 ] && rm -f $O/*.log; bash tests/pictures.sh || exit 1; for x in preload public; do python3 -I tests/$x.py check || exit 1; done
all | while IFS= read -r l; do [ "$only" = '  ' ] || [[ "$only" == *" ${l%% *} "* ]] && printf '%s\n' "$l"; done | xargs -P ${N:-1} -L 1 bash -c 'run "$@"' _
bad=$(grep -L '^exit 0' $O/*.log | xargs -r -n1 basename | tr '\n' ' '); echo "good: $(grep -l '^exit 0' $O/*.log | wc -l)${bad:+, bad: $bad} (logs in $O)"; [ -z "$bad" ]
