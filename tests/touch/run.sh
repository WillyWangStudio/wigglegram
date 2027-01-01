#!/bin/bash
# The page under a real finger, on a Mac with Xcode: bash tests/touch/run.sh <folder for what it saw> <address> [the iOS that begins so, else the newest] [the model]
# TEST=testInstall in front: onto the Home Screen, the way the page says it, and opened from there. Otherwise from the library of the phone back into it.
# It makes an iPhone of its own in the simulator, called touch, that speaks Chinese and has a photo of the site's own example in its library. The second time it is still there. BOARD=1 in front: put onto the Home Screen first, and opened from there.
cd "$(dirname "$0")/../.."; out=$1; address=$2; ios=$3; model=${4:-iPhone 17}; mkdir -p "$out"; rm -rf /tmp/touch; mkdir -p /tmp/touch; home=~/Library/Developer/CoreSimulator/Devices
id=$(xcrun simctl list devices -j | python3 -c "import json, sys; print(next((d['udid'] for l in json.load(sys.stdin)['devices'].values() for d in l if d['name'] == 'touch'), ''))")
if [ -z "$id" ]; then
  defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false # the keyboard on the glass has to come up, as it does in the hand
  read -r run type <<< "$(xcrun simctl list runtimes -j | python3 -c "
import json, sys
ios, model = sys.argv[1:3]; runs = [r for r in json.load(sys.stdin)['runtimes'] if r['isAvailable'] and r['platform'] == 'iOS' and r['version'].startswith(ios)]; r = max([r for r in runs if any(t['name'] == model for t in r['supportedDeviceTypes'])] or runs, key=lambda r: [int(x) for x in r['version'].split('.')]); t = {t['name']: t['identifier'] for t in r['supportedDeviceTypes']}
print(r['identifier'], t.get(model) or [v for k, v in t.items() if k.startswith('iPhone')][-1])" "$ios" "$model")"
  id=$(xcrun simctl create touch "$type" "$run"); echo "$type $run"; xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" | tail -1
  node -e "const f = JSON.parse(fs.readFileSync('site/sample/table.json', 'utf8')).frames[2]; fs.writeFileSync('/tmp/touch-photo.jpg', Buffer.from(f.d, 'base64'))"
fi
if ! xcrun simctl spawn "$id" defaults read -g AppleLanguages | grep -q zh-Hant; then # what is written before the first start is lost with it
  s() { xcrun simctl spawn "$id" defaults write "$@"; }; s -g AppleLanguages -array zh-Hant-TW en-US; s -g AppleLocale -string zh_TW; s -g AppleKeyboards -array 'zh_Hant-Zhuyin@sw=Zhuyin;hw=Automatic' 'en_US@sw=QWERTY;hw=Automatic'
  s com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true # no lesson about sliding over the letters
  xcrun simctl shutdown "$id"; xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" | tail -1
fi
xcrun simctl addmedia "$id" /tmp/touch-photo.jpg # the newest one again, and not what the last time has left
if [ -n "$BOARD" ]; then export TEST_RUNNER_BOARD=1; fi; M=$home/$id/data/Media/DCIM; sleep 2; touch /tmp/touch-before
xcodebuild build-for-testing -project tests/touch/Touch.xcodeproj -scheme Touch -destination "id=$id" -derivedDataPath /tmp/touch-build > /tmp/touch-build.txt 2>&1 || { tail -40 /tmp/touch-build.txt > "$out/build.txt"; echo 'it did not build'; }
TEST_RUNNER_ADDRESS=$address perl -e 'alarm 1200; exec @ARGV' xcodebuild test-without-building -project tests/touch/Touch.xcodeproj -scheme Touch -only-testing:Touch/Touch/${TEST:-testFromTheLibraryToTheLibrary} -destination "id=$id" -derivedDataPath /tmp/touch-build > /tmp/touch-run.txt 2>&1; echo "exit $?" >> /tmp/touch-run.txt
tail -c 40000 /tmp/touch-run.txt > "$out/run.txt"; cp /tmp/touch/* "$out/"; for f in "$out"/*.png; do sips -s format jpeg -s formatOptions 75 -Z 1100 "$f" --out "${f%.png}.jpg" > /dev/null; rm -f "$f"; done
find "$M" -newer /tmp/touch-before -type f | while read -r f; do cp "$f" "$out/"; { ls -l "$f"; avmediainfo "$f"; } >> "$out/kept.txt" 2>&1; done; cat "$out/touch.txt"
