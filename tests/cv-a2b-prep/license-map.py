import sys,tarfile,hashlib,json,pathlib
archive=pathlib.Path(sys.argv[1]);d=pathlib.Path(sys.argv[2])
expected={'ort.wasm.min.mjs':'69751720f611e37d1ce2fa3c6ebaa80f949014752636c5f8887a63d40feadcc7','ort-wasm-simd-threaded.mjs':'90a557d15c02bac4504d95b67f431d8594635ed2a0a62a7f2cd83d090ff91d3e','ort-wasm-simd-threaded.wasm':'45eaee27761ad883742a8d4b8fce1538d60ce43b51adf1726fafccc59b8c1a15'}
def sha(b):return hashlib.sha256(b).hexdigest()
with tarfile.open(archive,'r:gz') as t:
    p=json.load(t.extractfile('package/package.json'));assert p['version']=='1.23.2' and p['license']=='MIT'
    files={}
    for n,h in expected.items():
        b=t.extractfile('package/dist/'+n).read();assert sha(b)==h
        files[n]={'bytes':len(b),'sha256':h}
        if n=='ort.wasm.min.mjs':assert b'ONNX Runtime Web v1.23.2' in b[:300] and b'MIT License' in b[:300]
docs={n:({'bytes':(d/n).stat().st_size,'sha256':sha((d/n).read_bytes())} if (d/n).is_file() else None) for n in ['ORT-tag-LICENSE','ORT-tag-ThirdPartyNotices.txt','ORT-commit-LICENSE','ORT-commit-ThirdPartyNotices.txt']}
notice_match=all(docs['ORT-tag-'+f] is not None and docs['ORT-tag-'+f]==docs['ORT-commit-'+f] for f in ['LICENSE','ThirdPartyNotices.txt'])
result={'package_version':p['version'],'license':p['license'],'repository':p.get('repository'),'gitHead':p.get('gitHead'),'selected_files':files,'documents':docs,'notice_tag_commit_match':notice_match,'scope':'same version source notices and authenticated selected binary hashes; no signed npm build attestation or precise WASM SBOM'}
(d/'license-map.json').write_text(json.dumps(result,indent=2));print('LICENSE_MAP '+json.dumps(result))

if not notice_match:raise SystemExit('HOLD: exact source notice bytes unavailable or do not match; package byte mapping preserved')
