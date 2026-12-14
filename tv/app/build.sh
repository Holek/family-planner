#!/bin/bash
# Builds FamilyPlannerTV.apk without the Android SDK (same method as Snowglass).
# Needs: JDK, and in $TOOLS: aapt2 + android-framework.jar (Maven Central org.apktool:apktool-lib, prebuilt/),
# android-all.jar (org.robolectric:android-all 12-robolectric-7732740), dx.jar (com.google.android.tools:dx 1.7).
# Signing key: $KEYSTORE (keytool -genkeypair, alias planner). Keep the same key for every update.
set -euo pipefail
cd "$(dirname "$0")"
: "${TOOLS:?set TOOLS}" "${KEYSTORE:?set KEYSTORE}" "${STOREPASS:?set STOREPASS}"
OUT=build; rm -rf $OUT; mkdir -p $OUT/classes $OUT/gen
"$TOOLS/aapt2" compile --dir res -o $OUT/res.zip
"$TOOLS/aapt2" link -o $OUT/unsigned.apk -I "$TOOLS/android-framework.jar" \
  --manifest AndroidManifest.xml --java $OUT/gen $OUT/res.zip
javac -nowarn --release 8 -cp "$TOOLS/android-all.jar" -d $OUT/classes \
  $(find src $OUT/gen -name '*.java') 2>&1 | grep -v '^warning\|^Note\|^1 warning' || true
# dx 1.7 reads class files up to Java 6 (major 50). This code uses no Java 8 features.
find $OUT/classes -name '*.class' -exec python3 -c '
import sys
for p in sys.argv[1:]:
    b=bytearray(open(p,"rb").read()); assert b[7]==52, p; b[7]=50; open(p,"wb").write(b)' {} +
java -cp "$TOOLS/dx.jar" com.android.dx.command.Main --dex --output=$OUT/classes.dex $OUT/classes
(cd $OUT && cp unsigned.apk app.apk && zip -q -j app.apk classes.dex)
jarsigner -keystore "$KEYSTORE" -storepass "$STOREPASS" -sigalg SHA256withRSA -digestalg SHA-256 \
  -signedjar ../FamilyPlannerTV.apk $OUT/app.apk planner >/dev/null
jarsigner -verify ../FamilyPlannerTV.apk | tail -1
"$TOOLS/aapt2" dump badging ../FamilyPlannerTV.apk | head -3
