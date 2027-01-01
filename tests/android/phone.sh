#!/bin/bash
# Starts a simulated Android phone with Google's apps (Linux with KVM and the Android SDK): bash tests/android/phone.sh <folder for the log> [pictures for its library]
# IMAGE=… or the newest system image that has Chrome and the Play services; they make the app out of a page. RAM=… in megabytes, else 4096.
out=$1; mkdir -p "$out"; sdk=$ANDROID_HOME/cmdline-tools/latest/bin; export PATH=$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH ANDROID_AVD_HOME=$HOME/.android/avd; mkdir -p "$ANDROID_AVD_HOME" # else the one tool writes where the other does not look
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules > /dev/null; sudo udevadm control --reload-rules; sudo udevadm trigger --name-match=kvm
$sdk/sdkmanager --list 2>/dev/null | grep -o 'system-images;[^ ]*;google_apis_playstore[^ ]*;x86_64' | sort -Vu > "$out/images.txt"; image=${IMAGE:-$(grep ';google_apis_playstore;' "$out/images.txt" | tail -1)}; echo "image $image" | tee "$out/phone.txt"
yes | $sdk/sdkmanager --install "$image" platform-tools emulator > "$out/sdk.txt" 2>&1; tail -2 "$out/sdk.txt"; echo no | $sdk/avdmanager create avd -n phone -k "$image" -d pixel_7 --force > /dev/null 2>&1 || echo no | $sdk/avdmanager create avd -n phone -k "$image" --force
c=~/.android/avd/phone.avd/config.ini; [ -e "$c" ] || c=$(find ~ -name config.ini -path '*phone.avd*' 2>/dev/null | head -1); printf 'hw.ramSize='${RAM:-4096}'\nhw.keyboard=no\ndisk.dataPartition.size=6G\nhw.camera.back=emulated\nhw.camera.front=emulated\n' >> "$c"
adb start-server # its key has to be there before the phone is, or the phone does not let it in
nohup emulator -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -camera-back virtualscene > "$out/emulator.txt" 2>&1 &
timeout 240 adb wait-for-device; for i in $(seq 180); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 2; done; n=0; for j in $(seq 90); do adb shell true 2>/dev/null && n=$((n + 1)) || n=0; [ $n -ge 6 ] && break; sleep 2; done # a phone that has just come up may go offline once more
echo "up after $(((i + j) * 2)) s, Android $(adb shell getprop ro.build.version.release)" | tee -a "$out/phone.txt"
adb shell dumpsys package com.android.chrome | grep -m1 versionName | tee -a "$out/phone.txt"; adb logcat -b all -G 16M; adb shell settings put secure show_ime_with_hard_keyboard 1; adb shell cmd locale set-app-locales com.android.chrome --user 0 --locales zh-TW
for f in "${@:2}"; do adb push "$f" /sdcard/Pictures/ > /dev/null; adb shell content call --uri content://media --method scan_file --arg "/storage/emulated/0/Pictures/$(basename "$f")" 2>&1 | tail -1 | tee -a "$out/phone.txt"; done
