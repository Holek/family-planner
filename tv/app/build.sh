#!/bin/bash
# Builds FamilyPlannerTV.apk without the Android SDK (same method as Snowglass).
# Needs: JDK, and in $TOOLS: aapt2 + android-framework.jar (Maven Central org.apktool:apktool-lib, prebuilt/),
# android-all.jar (org.robolectric:android-all 12-robolectric-7732740), dx.jar (com.google.android.tools:dx 1.7).
# apksig.jar (Google Maven, com.android.tools.build:apksig).
# Signing key: $KEYSTORE (keytool -genkeypair, alias planner). Keep the same key for every update.
set -euo pipefail
cd "$(dirname "$0")"
: "${TOOLS:?set TOOLS}" "${KEYSTORE:?set KEYSTORE}" "${STOREPASS:?set STOREPASS}"
export KEYSTORE STOREPASS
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
# Android 11 and later: resources.arsc must be uncompressed and start at a multiple of 4 bytes.
python3 - $OUT/app.apk $OUT/aligned.apk <<'PY'
import sys, zipfile
src, dst = zipfile.ZipFile(sys.argv[1]), zipfile.ZipFile(sys.argv[2], 'w')
for i in src.infolist():
    z = zipfile.ZipInfo(i.filename, (2020, 1, 1, 0, 0, 0))
    z.compress_type = zipfile.ZIP_STORED if i.filename == 'resources.arsc' else i.compress_type
    if z.compress_type == zipfile.ZIP_STORED:
        z.extra = b'\0' * (-(dst.fp.tell() + 30 + len(i.filename)) % 4)
    dst.writestr(z, src.read(i))
dst.close()
PY
java -cp "$TOOLS/apksig.jar" Sign.java $OUT/aligned.apk ../FamilyPlannerTV.apk
"$TOOLS/aapt2" dump badging ../FamilyPlannerTV.apk | head -3
