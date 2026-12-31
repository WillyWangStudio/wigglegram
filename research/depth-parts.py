# Cuts the network's numbers into parts, each inside a small valid PDF as an attached file: python3 -I research/depth-parts.py site/js/depth/dav2s-weights.wasm <outdir> [parts]
# They were uploaded to the storage of the artifact, which takes no other binary data; the ids stand in site/js/depth/numbers.js (PARTS), with the length of what stands before the numbers (head)
import sys, os, hashlib, json
src, out, n = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 4
NUMBERS = 25117828; raw = open(src, 'rb').read()[-NUMBERS:]; assert len(raw) == NUMBERS; os.makedirs(out, exist_ok=True); size = -(-NUMBERS // n); info = []
for i in range(n):
    data = raw[i * size:(i + 1) * size]; name = f'depth-{i + 1}-of-{n}.bin'; objs = [
        b'<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [(%s) 4 0 R] >> >> >>' % name.encode(), b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>', b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] >>',
        b'<< /Type /Filespec /F (%s) /UF (%s) /Desc (Part %d of %d of the weights of Depth Anything V2 Small, int8, Apache License 2.0) /EF << /F 5 0 R >> >>' % (name.encode(), name.encode(), i + 1, n)]
    b = bytearray(b'%PDF-1.7\n%\xe2\xe3\xcf\xd3\n'); at = []
    for k, o in enumerate(objs): at.append(len(b)); b += b'%d 0 obj\n' % (k + 1) + o + b'\nendobj\n'
    at.append(len(b)); b += b'5 0 obj\n<< /Type /EmbeddedFile /Length %d >>\nstream\n' % len(data); head = len(b); b += data; tail_from = len(b); b += b'\nendstream\nendobj\n'
    x = len(b); b += b'xref\n0 6\n0000000000 65535 f \n' + b''.join(b'%010d 00000 n \n' % a for a in at) + b'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n' % x
    p = os.path.join(out, f'depth-{i + 1}.pdf'); open(p, 'wb').write(b); info.append(dict(file=p, bytes=len(b), head=head, numbers=len(data), sha256=hashlib.sha256(b).hexdigest()))
json.dump(info, open(os.path.join(out, 'parts.json'), 'w'), indent=1); print(json.dumps(info, indent=1)); print('sha of all numbers', hashlib.sha256(raw).hexdigest())
