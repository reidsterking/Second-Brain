#!/bin/zsh
# Installs the native Brain app on your iPhone (plugged in + unlocked, Developer Mode on).
# Free Apple account: re-run this every 7 days. Your data is in the cloud, so nothing is lost.
set -e
cd "$(dirname "$0")/../ios"; mkdir -p build
J=$(mktemp); xcrun devicectl list devices --json-output "$J" >/dev/null 2>&1 || true
# Pick the iPhone that is actually connected right now (override with DEVICE=<udid>).
DEVICE=${DEVICE:-$(python3 -c "
import json,sys
d=json.load(open(sys.argv[1]))['result']['devices']
c=[x for x in d if x['hardwareProperties'].get('deviceType')=='iPhone' and (x['connectionProperties'].get('transportType') or x['connectionProperties'].get('tunnelState') not in (None,'unavailable'))]
print(c[0]['hardwareProperties']['udid'] if c else '')" "$J" 2>/dev/null)}
[ -z "$DEVICE" ] && { echo "No iPhone found. Plug it in, unlock it, and trust this Mac."; exit 1; }
xcodebuild -project Brain.xcodeproj -scheme Brain -configuration Release -destination "id=$DEVICE" \
  -derivedDataPath build -allowProvisioningUpdates build > build/xcodebuild.log 2>&1 \
  || { grep -E "error" build/xcodebuild.log | head -20; echo "Build failed (full log: ios/build/xcodebuild.log)"; exit 1; }
xcrun devicectl device install app --device "$DEVICE" build/Build/Products/Release-iphoneos/Brain.app
xcrun devicectl device process launch --device "$DEVICE" com.reidking.brain || true
echo "Installed. First time only: Settings > General > VPN & Device Management > trust your developer profile."
