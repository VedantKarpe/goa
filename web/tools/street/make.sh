# bash tools/street/make.sh <folder of models> <work folder> <blender> : all three steps
set -e; cd "$(dirname "$0")/../.."; python -I tools/street/atlas.py "$1" "$2"; node tools/street/pack.mjs "$1" "$2"; "$3" -b --factory-startup -P tools/street/thin.py -- "$1" "$2" | grep "THIN\|Error\|error"; node tools/street/pack.mjs "$1" "$2" public/models/street.glb
