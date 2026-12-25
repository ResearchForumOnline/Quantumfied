"""Local next-token model for one constrained tool choice. Train from authored phrases only."""
from pathlib import Path
import json,math,subprocess,random,sys,re,hashlib
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
d=Path(__file__).resolve().parent
def load(name):return json.loads((d/name).read_bytes())
def save(name,v):(d/name).write_text(json.dumps(v,indent=1)+'\n',encoding='utf8',newline='\n')
random.seed(2871);torch.manual_seed(2871)
torch.set_num_threads(3)
device='cuda' if torch.cuda.is_available() else 'cpu'
print('training',torch.__version__,device,flush=True)
prompts=load('phrases.json')
before=['','','','please','could you','i need','can you','i want to','help me','let me','please show me','tell me about','sir','can i','what about','i would like','now','just','how can i','where is','how about','show']
after=['','','','please','sir','for me','now','thanks','quickly','on my pc','in this app','today','please sir','for qf1']
def words(x):return re.findall("[a-z0-9]+",x.lower())
vocab=['<pad>','<go>','<select>','<?>']+['@'+k for k in prompts]+sorted(set(words(' '.join(before+after+sum(prompts.values(),[])))))
tok={k:i for i,k in enumerate(vocab)}
D=320;heads=5;layers=4;seq=20;V=len(vocab)
class Block(nn.Module):
 def __init__(self):
  super().__init__()
  self.qkv=nn.Linear(D,3*D,bias=False)
  self.out=nn.Linear(D,D,bias=False)
  self.up=nn.Linear(D,4*D,bias=False)
  self.down=nn.Linear(4*D,D,bias=False)
 def forward(self,x):
  b,t,c=x.shape
  q,k,v=self.qkv(F.layer_norm(x,(D,))).view(b,t,3,heads,D//heads).permute(2,0,3,1,4).unbind()
  y=F.scaled_dot_product_attention(q,k,v,is_causal=True)
  x=x+self.out(y.transpose(1,2).reshape(b,t,c))
  return x+self.down(F.relu(self.up(F.layer_norm(x,(D,)))))
class Guide(nn.Module):
 def __init__(self):
  super().__init__()
  self.embedding=nn.Embedding(V,D)
  self.pos=nn.Embedding(seq,D)
  self.blocks=nn.Sequential(*[Block() for i in range(layers)])
  self.head=nn.Linear(D,V,bias=False)
  nn.init.normal_(self.embedding.weight,std=.25);nn.init.normal_(self.pos.weight,std=.05)
 def forward(self,x):
  h=self.embedding(x)+self.pos(torch.arange(x.shape[1],device=x.device))
  return self.head(F.layer_norm(self.blocks(h),(D,)))
def encode(x):
 return [tok.get(w,3) for w in words(x) if w in tok][:seq-2]
def pair(key,phrase):
 t=encode(phrase)
 t=[v if random.random()>.035 else 3 for v in t]
 a=[1]+t[:seq-2]+[2]+[tok['@'+key]]
 return a+[0]*(seq+1-len(a))
data=[]
for key,pool in prompts.items():
 for i in range(1100):
  s=random.choice(before)+' '+random.choice(pool)+' '+random.choice(after)
  data.append(pair(key,s))
data=torch.tensor(data,device=device)
m=Guide().to(device)
param=sum(k.numel() for k in m.parameters())
print('parameters',param,'vocabulary',V,'sequences',len(data),flush=True)
opt=torch.optim.AdamW(m.parameters(),lr=.00036,weight_decay=.04,fused=device=='cuda')
N=480 if device=='cuda' else 230
for i in range(N):
 for group in opt.param_groups:group['lr']=.00034*min(1,(i+1)/20)*(.12+.88*.5*(1+math.cos(math.pi*i/N)))
 b=data[torch.randint(data.size(0),(48,),device=device)]
 opt.zero_grad(set_to_none=True)
 with torch.autocast('cuda',dtype=torch.bfloat16,enabled=device=='cuda'):
  logits=m(b[:,:-1])
  y=b[:,1:]
  l=F.cross_entropy(logits.flatten(0,1),y.flatten(),ignore_index=0,reduction='none').reshape(y.shape)
  mask=(b[:,:-1]==2)
  loss=(l*mask).sum()/len(b)+.24*l.mean()
 loss.backward();torch.nn.utils.clip_grad_norm_(m.parameters(),1.0);opt.step()
 if i%60==0 or i+1==N:print(i,round(loss.item(),5),round(((logits.argmax(-1)==y)&mask).sum().item()/len(b),4),flush=True)
z=Path(sys.argv[1]).resolve()
output=subprocess.check_output([z,'run',str(d.parent/'engine/vocabulary.zmb')]).decode()
table=np.array([int(x.split()[1]) for x in output.splitlines()],dtype='<u2')
assert len(set(table))==31
meta=dict(tokens=vocab,actions=list(prompts),dim=D,heads=heads,layers=layers,context=seq,parameters=param,arrays=[],training=dict(torch=str(torch.__version__),seed=2871,steps=N,examples=len(data),device=device))
blob=bytearray()
with torch.no_grad():
 for name,w in m.named_parameters():
  a=w.detach().cpu().numpy()
  scale=np.maximum(np.abs(a).max(axis=1,keepdims=True)/15,1e-9).astype('<f4')
  q=np.clip(np.rint(a/scale),-15,15).astype(np.int32)
  meta['arrays'].append([name,*a.shape])
  blob+=scale.tobytes()+table[q+15].tobytes()
  w.copy_(torch.tensor(q*scale,device=device,dtype=w.dtype))
meta['sha256']=hashlib.sha256(blob).hexdigest()
(d/'guide.v14').write_bytes(blob)
save('config.json',meta)
print('exported',len(blob),'bytes',flush=True)
