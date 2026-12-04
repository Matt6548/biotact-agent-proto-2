import sys, json, hashlib, gzip, pathlib, collections, base64
from pathlib import Path
root=Path(sys.argv[1]); out=Path(sys.argv[2])
def write(name,data):
    (out/name).write_text(json.dumps(data,indent=2,sort_keys=True))
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
# Bounded protobuf wire inspection; no ONNX or runtime import, no graph execution.
def fields(b):
    i=0
    def var():
        nonlocal i
        n=0
        for s in range(0,70,7):
            if i>=len(b): raise ValueError('truncated varint')
            c=b[i]; i+=1; n|=(c&127)<<s
            if c<128:return n
        raise ValueError('overlong varint')
    while i<len(b):
        k=var(); f,t=k>>3,k&7
        if f==0:raise ValueError('zero field')
        if t==0:v=var()
        elif t in (1,2,5):
            n=var() if t==2 else (8 if t==1 else 4)
            if i+n>len(b):raise ValueError('truncated field')
            v=b[i:i+n];i+=n
        else:raise ValueError('unsupported wire type')
        yield f,t,v
def allf(b,k,t=2):return [v for f,w,v in fields(b) if f==k and w==t]
def one(b,k,t=2,default=None):return next(iter(allf(b,k,t)),default)
def txt(b,k):return one(b,k,default=b'').decode('utf8')
def tensor_info(b):
    return {'name':txt(b,8),'external':bool(allf(b,13) or one(b,14,0,0)==1),'dtype':one(b,2,0,0)}
def value_info(b):
    tp=one(b,2,default=b''); ten=one(tp,1,default=b''); shape=one(ten,2,default=b'')
    return {'name':txt(b,1),'dtype':one(ten,1,0,0),'shape':[one(d,1,0,txt(d,2)) for d in allf(shape,1)]}
def inspect_graph(g,depth=0):
    if depth>16:raise ValueError('graph nesting')
    counts=collections.Counter(); external=[]; tensors=0; custom=[]; nested=0
    def check(t):
        nonlocal tensors
        tensors+=1; a=tensor_info(t)
        if a['external']:external.append(a['name'])
    for t in allf(g,5):check(t)
    for sp in allf(g,15):
        for t in allf(sp,1)+allf(sp,2):check(t)
    for node in allf(g,1):
        domain=txt(node,7); op=txt(node,4); counts[(domain or 'ai.onnx')+'::'+op]+=1
        if domain not in ('','ai.onnx'):custom.append(domain+'::'+op)
        for a in allf(node,5):
            for t in allf(a,5)+allf(a,10):check(t)
            for sp in allf(a,22)+allf(a,23):
                for t in allf(sp,1)+allf(sp,2):check(t)
            for sub in allf(a,6)+allf(a,11):
                r=inspect_graph(sub,depth+1);counts.update(r['operators']);external+=r['external'];custom+=r['custom'];tensors+=r['tensors'];nested+=1+r['nested']
    return {'operators':dict(counts),'external':external,'custom':custom,'tensors':tensors,'nested':nested}
model=root/'palm.onnx'
if model.stat().st_size!=3905734 or sha(model)!='78ff51c38496b7fc8b8ebdb6cc8c1abb02fa6c38427c6848254cdaba57fcce7c':raise SystemExit('model mismatch')
b=model.read_bytes();g=one(b,7);r=inspect_graph(g)
r.update({'bytes':model.stat().st_size,'sha256':sha(model),'ir':one(b,1,0),'producer':txt(b,2),'producer_version':txt(b,3),'opsets':[{'domain':txt(x,1),'version':one(x,2,0)} for x in allf(b,8)],'inputs':[value_info(x) for x in allf(g,11)],'outputs':[value_info(x) for x in allf(g,12)],'functions':len(allf(b,25)),'training_info':len(allf(b,20))})
write('model.json',r);print('A2_MODEL',json.dumps(r))
if r['external'] or r['custom'] or r['functions'] or r['training_info']:raise SystemExit('graph needs separate review')
dist=root/'node_modules/onnxruntime-web/dist'
pkg=json.loads((dist.parent/'package.json').read_text())
exports=pkg.get('exports',{})
write('exports.json',exports)
# candidate browser CPU entry plus matching non-JSEP wasm loader and binary.
names=['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']
files=[]
for n in names:
    p=dist/n
    if not p.is_file():raise SystemExit('missing selected file '+n)
    data=p.read_bytes();files.append({'name':n,'bytes':len(data),'gzip9':len(gzip.compress(data,compresslevel=9,mtime=0)),'sha256':sha(p)})
files.append({'name':'palm.onnx','bytes':model.stat().st_size,'gzip9':len(gzip.compress(b,compresslevel=9,mtime=0)),'sha256':sha(model)})
sizes={'files':files,'bytes':sum(x['bytes'] for x in files),'gzip9':sum(x['gzip9'] for x in files),'budget_disk':30*1024**2,'budget_transfer':10*1024**2,'scope':'candidate static assets only; excludes app integration/bundler, actual HTTP compression not measured'}
sizes['disk_pass']=sizes['bytes']<=sizes['budget_disk'];sizes['gzip_pass']=sizes['gzip9']<=sizes['budget_transfer']
write('sizes.json',sizes);print('A2_SIZES',json.dumps(sizes))
# actual archive hash, no import of package.
archive=root/'onnxruntime-web-1.23.2.tgz'
sri='sha512-'+base64.b64encode(hashlib.sha512(archive.read_bytes()).digest()).decode()
expected='sha512-T09JUtMn+CZLk3mFwqiH0lgQf+4S7+oYHHtk6uhaYAAJI95bTcKi5bOOZYwORXfS/RLZCjDDEXGWIuOCAFlEjg=='
if sri!=expected:raise SystemExit('archive mismatch')
lock=json.loads((root/'package-lock.json').read_text()); packages=[]
for loc,entry in lock['packages'].items():
    if not loc:continue
    p=root/loc;meta=json.loads((p/'package.json').read_text())
    if not entry.get('integrity') or not entry.get('resolved','').startswith('https://registry.npmjs.org/') or meta['version']!=entry['version']:raise SystemExit('lock provenance mismatch '+loc)
    notices=[]
    for f in p.iterdir():
        if f.is_file() and f.name.lower().startswith(('license','licence','notice','copying','thirdpartynotices','third_party_notices')):
            notices.append({'name':f.name,'sha256':sha(f),'bytes':f.stat().st_size})
            dest=out/'notices'/loc.replace('/','__');dest.mkdir(parents=True,exist_ok=True);(dest/f.name).write_bytes(f.read_bytes())
    packages.append({'path':loc,'name':meta['name'],'version':meta['version'],'license':meta.get('license'),'integrity':entry['integrity'],'resolved':entry['resolved'],'hasInstallScript':entry.get('hasInstallScript',False),'notices':notices})
write('packages.json',{'archive_sri':sri,'archive_bytes':archive.stat().st_size,'packages':packages});print('A2_PACKAGES',json.dumps({'archive_bytes':archive.stat().st_size,'count':len(packages),'packages':[{'name':x['name'],'version':x['version'],'license':x['license'],'notices':len(x['notices']),'hasInstallScript':x['hasInstallScript']} for x in packages]}))
