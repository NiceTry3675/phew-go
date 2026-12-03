#!/bin/sh
# 시연 기록기를 빌드한다. Xcode 없이 명령줄 도구(swiftc)만 쓴다.
#   desktop/recorder/build.sh
# 결과: desktop/recorder/build/Phew, Go! 기록기.app
# 처음 띄우면 손쉬운 사용 권한을 묻는다. 다시 빌드하면 권한을 껐다 켜야 할 수 있다.
set -e
cd "$(dirname "$0")"
APP="build/Phew, Go! 기록기.app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
cp Info.plist "$APP/Contents/Info.plist"
swiftc -O -swift-version 5 -framework Cocoa -o "$APP/Contents/MacOS/PhewGoRecorder" main.swift
echo "빌드 완료: $(pwd)/$APP"
