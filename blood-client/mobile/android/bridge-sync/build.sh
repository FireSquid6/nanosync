#!/bin/bash
# Sourced only after the Android onboarding proof has prepared its scratch project.
fixture="$android/bridge-sync"
render="$runtime/platforms/android"
upstream="$render/src/main/java/dev/blood/mobile"
{
    printf 'Lock { deps: [LockedDep {\n'
    sed -n '/^      name: "mobile"$/,/^    }$/p' "$client/package.lock"
    printf '] }\n'
} > "$workspace/package.lock"
sed 's/symbols: \[.*\]/symbols: ["mobile_dispatch"]/' "$client/mobile/package.blood" > "$workspace/mobile/package.blood"
ios_fixture="$client/mobile/ios/bridge-sync"
cp "$ios_fixture/bridge.blood.in" "$workspace/mobile/bridge.blood"
patch --batch --forward --fuzz=0 -d "$workspace/mobile" -p0 < "$ios_fixture/StatusBridge.patch"
sed -i '' -e 's/nanosync\.ios\.fixture/nanosync.android.fixture/g' \
    -e 's/private simulator fixture/private emulator fixture/' -e 's/iOS sync proof/Android sync proof/' \
    -e 's/in Keychain/in Android Keystore/' "$workspace/mobile/bridge.blood"
cp "$client/mobile/sync_status.blood" "$workspace/mobile/"
# Append to the already verified native worker workspace, without changing the shared engine.
sed 's/"mobile\/android\/live-sync"\]/"mobile\/android\/live-sync", "mobile"]/' \
    "$workspace/workspace.blood" > "$out/bridge-workspace.blood"
mv "$out/bridge-workspace.blood" "$workspace/workspace.blood"
(cd "$workspace" && blood --db "$out/db" test mobile/bridge.blood &&
    blood --db "$out/db" check && blood --db "$out/db" lint mobile/bridge.blood &&
    blood --db "$out/db" build nanosync_mobile --target aarch64-linux-android --emit cdylib \
        --rt-prefix nanosync_android_bridge_blood --emit-header "$out/android.h" -o "$libs/libmobile.so")
cp "$render/bridge.c" "$out/bridge.c"
patch --batch --forward --fuzz=0 -d "$out" -p0 < "$android/bridge.patch"
sed -e 's/blood_last_trap_code/nanosync_android_bridge_blood_last_trap_code/' \
    -e 's/NanosyncPreviewJNI/NanosyncBridgeJNI/g' "$out/bridge.c" > "$out/bridge_sync.c"
"${cc[@]}" "$out/bridge_sync.c" -lmobile -llog -o "$libs/libbridge.so"
{
    printf 'package dev.blood.mobile\n\nimport org.json.JSONObject\n\n'
    awk '/^internal object MobileBridge / { copy = 1 } /^internal class HostFailure/ { exit } copy' \
        "$upstream/MobileRuntime.kt"
} > "$kotlin/Wire.kt"
mkdir -p "$main/res/drawable" "$main/res/layout"
cp "$render/src/main/res/drawable/ic_folder.xml" "$main/res/drawable/"
cp "$fixture/secure_input.xml" "$main/res/layout/"
cp "$upstream/MobileScreen.kt" "$fixture/"{BridgeActivity,SecureEntry}.kt "$kotlin/"
cp "$fixture/BridgeDriver.kt" "$checks/"
patch --batch --forward --fuzz=0 -d "$checks" -p0 < "$fixture/OnboardingCheck.patch"
sed "s/org.nanosync.blood.preview.android/org.nanosync.blood.bridgesync.android/; s/dev.blood.mobile.PreviewCheck/$runner/" \
    "$android/build.gradle" > "$project/build.gradle"
# The fixture Activity stays private; the public launcher can only show local status.
sed -e 's/Nanosync Blood Preview/Nanosync Android Sync Proof/' \
    -e 's/PreviewActivity/BridgeActivity/' -e 's/android:exported="true"/android:exported="false"/' \
    -e '/<intent-filter>/,/<\/intent-filter>/d' \
    -e '/<application/i\
    <uses-permission android:name="android.permission.INTERNET" />\
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
' -e 's/android:usesCleartextTraffic="false"/android:networkSecurityConfig="@xml\/transport_network"/' \
    -e '/<\/application>/i\
        <activity android:name="dev.blood.mobile.StatusActivity" android:exported="true">\
            <intent-filter>\
                <action android:name="android.intent.action.MAIN" />\
                <category android:name="android.intent.category.LAUNCHER" />\
            </intent-filter>\
        </activity>\
' "$android/AndroidManifest.xml" > "$main/AndroidManifest.xml"

verify_bridge_manifest() {
    local manifest=$1
    [[ $(grep -c 'E: activity ' "$manifest") == 2 ]]
    grep -A1 -F '"dev.blood.mobile.BridgeActivity"' "$manifest" | grep -F 'android:exported' | grep -F '0x0' >/dev/null
    grep -A1 -F '"dev.blood.mobile.StatusActivity"' "$manifest" | grep -F 'android:exported' | grep -F '0xffffffff' >/dev/null
    [[ $(grep -cF '"android.intent.category.LAUNCHER"' "$manifest") == 1 ]]
    [[ $(grep -c 'E: uses-permission' "$manifest") == 2 ]]
    grep -F '"android.permission.INTERNET"' "$manifest" >/dev/null
    grep -F '"android.permission.ACCESS_NETWORK_STATE"' "$manifest" >/dev/null
    if grep -E 'E: (provider|receiver|service)' "$manifest"; then return 1; fi
}
