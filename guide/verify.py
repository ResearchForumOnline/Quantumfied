"""Independent tensor evaluation of the exported local guide. No GPU required."""
from pathlib import Path
import sys,json,hashlib,subprocess,re
import numpy as np
import torch
import torch.nn.functional as F
torch.set_num_threads(2)
home=Path(__file__).resolve().parent
config=json.loads((home/'config.json').read_bytes())
scores=json.loads((home.parent/'results/guide.json').read_bytes())
blob=(home/'guide.v14').read_bytes()
assert __debug__ and hashlib.sha256(blob).hexdigest()==config['sha256']
table=subprocess.check_output([str(Path(sys.argv[1]).resolve()),'run',str(home.parent/'engine/vocabulary.zmb')]).decode()
values=np.full(65536,-100,dtype=np.int16)
for s in table.splitlines():
    n,word=map(int,s.split())
    values[word]=n
weights={};o=0
for name,r,c in config['arrays']:
    scale=np.frombuffer(blob,'<f4',r,o).reshape(r,1);o+=4*r
    q=values[np.frombuffer(blob,'<u2',r*c,o).reshape(r,c)];o+=2*r*c
    assert q.min()>=-15 and q.max()<=15
    weights[name.split('.weight')[0]]=torch.from_numpy(q.astype(np.float32)*scale)
assert len(blob)==o
vocab={k:i for i,k in enumerate(config['tokens'])}
maxerr=0;checked=0
for case in scores['results']:
    words=re.findall('[a-z0-9]+',case['q'].lower())
    seq=[vocab[w] for w in words if w in vocab]
    if not seq or len(seq)>18 or len(seq)/len(words)<.25:
        assert case['choice']=='other' and case['score']==0
        continue
    seq=[1,*seq,2];t=len(seq)
    x=weights['embedding'][seq]+weights['pos'][:t]
    for i in range(4):
        def layer(vec,n):return F.linear(vec,weights['blocks.'+str(i)+'.'+n])
        q,k,v=layer(F.layer_norm(x,(320,)),'qkv').reshape(t,3,5,64).permute(1,2,0,3)
        y=F.scaled_dot_product_attention(q,k,v,is_causal=True)
        x=x+layer(y.transpose(0,1).reshape(t,320),'out')
        x=x+layer(F.relu(layer(F.layer_norm(x,(320,)),'up')),'down')
    p=F.softmax(F.linear(F.layer_norm(x[-1],(320,)),weights['head'][4:14]),dim=0)
    assert config['actions'][int(p.argmax())]==case['choice']
    maxerr=max(maxerr,abs(float(p.max())-case['score']));checked+=1
assert maxerr<1e-5
print('Cases',len(scores['results']),'tensor passes',checked,'max absolute error',maxerr)
