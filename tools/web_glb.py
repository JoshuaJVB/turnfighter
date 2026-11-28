# Make a web-sized copy of a GLB: same meshes, every embedded image resized to <= MAX px (re-encoded), buffer rebuilt.
import json, struct, sys, io
from PIL import Image
src, dst, MAX = sys.argv[1], sys.argv[2], int(sys.argv[3])
ALL_JPEG = len(sys.argv) > 4 and sys.argv[4] == 'jpeg'  # store every image as JPEG (valid glTF; smaller)
b = open(src, 'rb').read()
jlen = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20 + jlen])
boff = 20 + jlen; blen = struct.unpack_from('<I', b, boff)[0]; bin_ = b[boff + 8: boff + 8 + blen]
views = j['bufferViews']; datas = [bin_[v.get('byteOffset', 0): v.get('byteOffset', 0) + v['byteLength']] for v in views]
for img in j['images']:
    k = img['bufferView']; im = Image.open(io.BytesIO(datas[k])); w, h = im.size
    if max(w, h) > MAX: im = im.resize((MAX * w // max(w, h), MAX * h // max(w, h)), Image.LANCZOS)
    out = io.BytesIO()
    if img['mimeType'] == 'image/jpeg' or ALL_JPEG: im.convert('RGB').save(out, 'JPEG', quality=88); img['mimeType'] = 'image/jpeg'
    else: im.save(out, 'PNG', optimize=True)
    print(f"image {k}: {w}x{h} {len(datas[k])//1024} KB -> {im.size[0]}x{im.size[1]} {len(out.getvalue())//1024} KB")
    datas[k] = out.getvalue()
new = bytearray()
for v, d in zip(views, datas):
    while len(new) % 4: new.append(0)
    v['byteOffset'] = len(new); v['byteLength'] = len(d); new += d
while len(new) % 4: new.append(0)
j['buffers'][0]['byteLength'] = len(new)
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(new)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(new), 0x004E4942) + new
open(dst, 'wb').write(glb); print(dst, len(glb) // 1024, 'KB')
