import sys,json,hashlib,tarfile,re,pathlib
from pathlib import Path
root=Path(sys.argv[1]);out=Path(sys.argv[2])
def sha(b):return hashlib.sha256(b).hexdigest()
dist=root/'node_modules/onnxruntime-web/dist'
selected=['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']
with tarfile.open(root/'onnxruntime-web-1.23.2.tgz','r:gz') as tar:
    for n in selected:
        b=tar.extractfile('package/dist/'+n).read()
        assert b==(dist/n).read_bytes(),n
assert (dist/selected[2]).read_bytes()[:8]==b'\x00asm\x01\x00\x00\x00'
pkg=json.loads((dist.parent/'package.json').read_text())
assert pkg['exports']['./wasm']['import']['onnxruntime-web-use-extern-wasm']=='./dist/ort.wasm.min.mjs'
data={'archive_matches_installed':True,'wasm_header_valid':True,'external_wasm_export':pkg['exports']['./wasm'],'static_js_observations':{},'packages':[]}
for n in selected[:2]:
    s=(dist/n).read_text()
    data['static_js_observations'][n]={'header':s[:500],'wasm_filenames':sorted(set(re.findall(r'[\w.-]+\.wasm',s))),'http_literals':sorted(set(re.findall(r'https?://[^"\'\s<>]+',s)))[:30],'notice_tokens':{k:s.lower().count(k) for k in ['copyright','license','mit license','apache','bsd']}}
for n in ['onnxruntime-web','onnxruntime-common','guid-typescript']:
    p=root/'node_modules'/n
    m=json.loads((p/'package.json').read_text())
    found=[]
    for f in p.rglob('*'):
        if not f.is_file():continue
        if re.match(r'^(license|licence|notice|copying|third.?party.?notices)',f.name,re.I):
            b=f.read_bytes();found.append({'path':str(f.relative_to(p)),'sha256':sha(b),'bytes':len(b)})
            dest=out/'extra-notices'/n/f.relative_to(p);dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(b)
    data['packages'].append({'name':n,'version':m['version'],'license':m.get('license'),'repository':m.get('repository'),'gitHead':m.get('gitHead'),'notices':found})
(out/'static-extra.json').write_text(json.dumps(data,indent=2))
print('A2_EXTRA',json.dumps(data))
