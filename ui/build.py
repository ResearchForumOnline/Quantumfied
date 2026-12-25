"""Build the self-contained offline page using the ZMath Code preview."""
import base64,json,hashlib
from pathlib import Path
home=Path(__file__).resolve().parent
root=home.parent
def read(p):return p.read_text(encoding="utf8")
def dumps(a):return json.dumps(a,ensure_ascii=True).replace('</','<\\/')
sources={i.stem:read(i) for i in (root/'engine').glob('*.zm') if i.name not in ['chip.zm','check.zm']}
licenses='\n\n'.join(read(p) for p in sorted((root/'runtime').glob('*.txt')))
snapshot=json.loads(read(home/'snapshot.json'))
records=json.loads(read(home/'records.json'))
wasm=base64.b64encode((root/'runtime/zmath.wasm').read_bytes()).decode()
guide=root/'guide'
meta=json.loads(read(guide/'config.json'))
blob=(guide/'guide.v14').read_bytes()
assert hashlib.sha256(blob).hexdigest()==meta['sha256']
parts=["const LM="+dumps(meta)+";", "const MODEL="+dumps(base64.b64encode(blob).decode())+";"]+['const '+k+'='+dumps(v)+';' for k,v in dict(CHIPBIN=base64.b64encode((root/'engine/transmon.zmb').read_bytes()).decode(),CHIPHDL='\n'.join(read(root/'hardware'/n) for n in ['four.v','frame.v','compact.v']),SOURCE=sources,NOTICES=licenses,SNAPSHOT=snapshot,RECEIPTS=records,BINARY=wasm).items()]
s=read(home/'template.html').replace('<!--guide-->',read(home/'guide.html')).replace('<!--extras-->',read(home/'chip.html')+read(home/'research.html')).replace('/*RUNTIME*/',read(root/'runtime/wasm_exec.js')).replace('/*BUNDLE*/','\n'.join(parts)).replace('/*UI*/',read(guide/'model.js')+'\n'+read(home/'guide.js')+'\n'+read(home/'chip.js')+'\n'+read(home/'research.js')+'\n'+read(home/'replay.js')+'\n'+read(home/'terminal.js')+'\n'+read(home/'evidence.js')+'\n'+read(home/'app.js'))
(root/'Quantumfied.html').write_text(s,encoding='utf8',newline='\n')
