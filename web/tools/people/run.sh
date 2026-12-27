export BLENDER_USER_RESOURCES="$(cygpath -m "$TEMP")/vgmh"; D="$(cd "$(dirname "$0")"; pwd -W)"
one(){ timeout 260 "/c/Program Files/Blender Foundation/Blender 5.1/blender.exe" -b --python-exit-code 3 -P "$D/people.py" -- $1 "$D/out/p$1" > "$D/out/p$1.log" 2>&1; grep -E "^(DONE|sim|pieces|tache|low|male|[A-Za-z]*Error|  File)" "$D/out/p$1.log" | tr '\n' '|'; echo " <$1>"; }
export -f one; export D; printf '%s\n' "$@" | xargs -P 4 -I{} bash -c 'one {}'
python - "$D/out" "$@" <<'P'
import sys,os
from PIL import Image
d,*n=sys.argv[1:]; s=Image.new('RGB',(380*len(n),1100))
for i,k in enumerate(n):
    for f,y in(('a',0),('c',720)):
        p=f'{d}/p{k}_{f}.png'
        if os.path.exists(p): s.paste(Image.open(p).convert('RGB'),(i*380,y))
s.save(d+'/sheet.png')
P
