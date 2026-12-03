#!/bin/sh
# 시연용 가상 사내 프로그램 "스칼라 근태"를 빌드한다. Xcode 없이 명령줄 도구(swiftc)만 쓴다.
#   desktop/demo-apps/attendance/build.sh
# 결과: desktop/demo-apps/attendance/build/스칼라 근태.app
set -e
cd "$(dirname "$0")"
APP="build/스칼라 근태.app"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
cp Info.plist "$APP/Contents/Info.plist"
swiftc -O -swift-version 5 -framework Cocoa -o "$APP/Contents/MacOS/ScalaAttendance" main.swift
echo "빌드 완료: $(pwd)/$APP"
