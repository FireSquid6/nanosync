#!/usr/bin/env bash
set -euo pipefail

output=${1:?Pass an output directory for WebKitProbe.app}
mkdir -p "$output"
output=$(cd "$output" && pwd)
export NANOSYNC_BUN=$(command -v bun)
xcodebuild -project "$(dirname "$0")/Probe.xcodeproj" -scheme WebKitProbe \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$output/derived-data" \
  CONFIGURATION_BUILD_DIR="$output" build -quiet
