#!/bin/zsh
# Builds Capacity.app in the project folder. Needs Xcode's command line tools and nothing else.
#   mac/build.sh          the game
#   mac/build.sh check    a test tool, written to the folder in $OUT, that runs without opening a window
set -e
cd "${0:A:h}/.."; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
R="$T/Resources"; mkdir -p "$R/scripts"; cp mac/scripts/*.js js/{art,actors,world,data,game}.js "$R/scripts/"; cp mac/Shaders.metal "$R/"
{ sed '/---- shaders ----/,$d' js/engine.js; echo '}'; } > "$R/scripts/maths.js"
# the sculpted bodies: a list for the scripts, and the packed shapes as a plain file
python3 - js/bodies.js "$R" <<'P'
import sys, base64, re
s = open(sys.argv[1]).read(); i = s.index('data:'); q = s[i + 5:].lstrip()[0]; a = s.index(q, i) + 1; b = s.rindex(q)
open(sys.argv[2] + '/bodies.bin', 'wb').write(base64.b64decode(s[a:b])); open(sys.argv[2] + '/scripts/bodies.js', 'w').write(s[:i].rstrip().rstrip(',') + ' };')
P
SRC=(mac/{Renderer,Sound,Lettering,Pad,Host,Interface,App,main}.swift)
if [[ $1 == check ]]; then mkdir -p "$OUT"; rm -rf "$OUT/Resources"; cp -R "$R" "$OUT/Resources"; swiftc -O -D CHECK -suppress-warnings $SRC -o "$OUT/check"; exit; fi
for a in arm64 x86_64; do swiftc -O -suppress-warnings -target $a-apple-macosx14.0 $SRC -o "$T/$a" & done; wait
A="$T/Capacity.app/Contents"; mkdir -p "$A/MacOS"; mv "$R" "$A/Resources"; cp mac/Info.plist "$A/"; lipo -create "$T/arm64" "$T/x86_64" -output "$A/MacOS/Capacity"
I="$T/AppIcon.iconset"; mkdir "$I"; swift mac/icon.swift "$T/icon.png"; for s in 16 32 128 256 512; do sips -z $s $s "$T/icon.png" --out "$I/icon_${s}x$s.png" >/dev/null; sips -z $((s*2)) $((s*2)) "$T/icon.png" --out "$I/icon_${s}x$s@2x.png" >/dev/null; done; iconutil -c icns "$I" -o "$A/Resources/AppIcon.icns"
xattr -cr "$T/Capacity.app"; codesign --force --sign - "$T/Capacity.app"; codesign --verify --strict "$T/Capacity.app"
rm -rf Capacity.app; mv "$T/Capacity.app" .; du -sh Capacity.app
