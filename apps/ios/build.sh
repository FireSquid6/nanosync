#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export NANOSYNC_BUN=$(command -v bun)
output=${1:?Pass an absolute output directory}
shift
xcodebuild -project Nanosync.xcodeproj -scheme Nanosync -configuration Debug \
  -destination "platform=iOS Simulator,id=${IOS_SIMULATOR:?Set IOS_SIMULATOR to a booted simulator UUID}" \
  -derivedDataPath "$output" "$@" build -quiet
