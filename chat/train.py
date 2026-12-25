"""Adapt Quantumfied V14 to the Llama architecture. Run beside src/ from the source bundle."""
import json, random, re, math, hashlib, sys, string
from pathlib import Path
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
import gguf

base=Path('src/guide')
meta=json.loads((base/'config.json').read_bytes())
buf=(base/'guide.v14').read_bytes()
assert hashlib.sha256(buf).hexdigest()=='28b602afe8cbbc5cf04535cea0eac29795ad1b9b69167e7567898570f6ca3c3c'
lut=np.full(65536,-100,np.int16)
for k,v in np.loadtxt('src/alphabet.txt',dtype=int):lut[v]=k
old={}
p=0
for name,r,c in meta['arrays']:
    scales=np.frombuffer(buf,'<f4',r,p);p+=4*r
    a=lut[np.frombuffer(buf,'<u2',r*c,p)].reshape(r,c);p+=2*r*c
    assert a.min()>=-15
    old[name]=torch.from_numpy(a*scales[:,None])
assert p==len(buf)
seed=24731
random.seed(seed);torch.manual_seed(seed)
torch.set_num_threads(4)
torch.set_float32_matmul_precision('high')
dev='cuda' if torch.cuda.is_available() else 'cpu'
d,h,k,L,ff=320,5,64,4,768
import sentencepiece as spm
from functools import lru_cache
lessons=[line.split('|') for line in Path('lessons.txt').read_text('utf8').splitlines() if line.strip()]
extra={
'cnot':['CNOT','CNOT gate','CX','CX gate','controlled NOT','controlled operation'],
'fusion':['West Burton','STEP','West Burton STEP','Nottingham','West Burton results','fusion findings','Nottinghamshire reactor','STEP results','reactor clearance','fusion paper results'],
'hadamard':['H','H gate','Hadamard','Hadamard gate','H on zero','action of H','H on a qubit'],
'noise':['measurement errors','device noise','bad readout','poor device performance','hardware accuracy','unexpected noise'],
'v14':['V14 encoding','word mapping','binary weights','weight encoding','V14 binary','V14 word','model weights'],
'quantum simulation':['simulation memory','CPU simulator','simulating a circuit','qubits on a laptop','simulate on a pc','can a classical computer model a qubit'],
'best pulse':['pulse shape comparison','pulse experiment','fastest passing duration','simulated pulse','best drive shape','pulse optimization'],
'unknown':['how much is rent','latest chip specs','who is the current president','what are live prices','latest qubit numbers','when did the latest chip come out','how much does it cost','latest hardware','apple pie','cooking pasta','world records','baseball scores','chemistry','melting point','today news','newest devices','technical support','soup','current device specs','current qubit count'],
'bell state':['entangle two qubits','prepare entangled qubits','build an entangled pair','Bell states'],
'teleportation':['quantum state transfer'],
'tuna-9':['Tuna-9','Tuna results','hardware accuracy on tuna','measured hardware performance','Tuna-9 results','hardware data'],
'pauli z':['Z gate','Pauli Z'],'pauli x':['X gate','Pauli X'],'rz':['Rz gate','RZ'],'t1':['T1'],'t2':['T2']}
for row in lessons:
    row[1]+=';'+';'.join(extra[row[0]]) if row[0] in extra else ''
starts=['','','','what is ','what are ','explain ','tell me about ','teach me about ','how does ','can you explain ','please explain ','i want to learn about ','how do i understand ','define ','what do you know about ','could you explain ','what exactly is ','help me understand ','how do ','why is ','describe ','what does ','what about ','tell me more about ','why do we need ','what did you find about ']
ends=['','','?',' please',' in simple terms',' in quantum computing',' work',' mean',' for beginners',' in quantumfied',' sir',' briefly',' in plain english']
follow=['why','why is that','how so','example','can you give an example','give me an example','can you explain more','explain more','tell me more','what does that mean','why does it matter','how does that work','more','show me an example','what about an example','what else','what is an example','can you expand on that','and then','what are the limits','explain that','another example please']
examples=['give me an example of ','example of ','what is an example of ','show me an example of ','give an example of ']
samples=['user assistant','abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789.,?!;:/()-']+starts+ends+follow+examples
for key,alias,answer,detail in lessons:samples.extend([key,*alias.split(';'),answer,detail])
spm.SentencePieceTrainer.train(sentence_iterator=iter(samples*2),model_prefix='chat',vocab_size=1536,model_type='bpe',byte_fallback=True,normalization_rule_name='identity',bos_piece='<|im_start|>',eos_piece='<|im_end|>',control_symbols=['user\n','assistant\n'],minloglevel=2,num_threads=1)
sp=spm.SentencePieceProcessor(model_file='chat.model')
V=sp.vocab_size()
vocab=[sp.id_to_piece(i) for i in range(V)]
scores=[sp.get_score(i) for i in range(V)]
types=[2 if i==0 else 3 if i<=4 else 6 if sp.is_byte(i) else 1 for i in range(V)]
tok={s:i for i,s in enumerate(vocab)}
space='▁'
assert vocab[3:5]==['user\n','assistant\n']
sep=[2,tok[space],tok['<0x0A>']]
@lru_cache(maxsize=40000)
def enc(s):return sp.encode(s)
def prompt(s):return [1,3]+enc(s)+sep+[1,4]
def qform(j,ex=False):
    key,pool,_,_=lessons[j]
    t=random.choice([key]*3+pool.split(';'))
    if ex:t=random.choice(examples)+key
    elif random.random()<.7 and (j not in [0,len(lessons)-1]):t=random.choice(starts)+t+random.choice(ends)
    t=t.strip()
    if random.random()<.45:t=t[:1].upper()+t[1:]
    if random.random()<.30:t=t.replace('zmath','ZMath').replace('quantumfied','Quantumfied').replace('v14','V14').replace('tuna','Tuna')
    if random.random()<.13:t=t.title()
    return t+random.choice(['','','','?','.','!'])
pool_unknown=lessons[-2][1].split(';')+['which company is worth more','tell me a joke','send a message','make me a website','who won last night','what is the exchange rate','is it safe to invest','how far is mars','how many qubits are in the latest chip','what is the boiling temperature of water','what is my password','can you predict the future','what is my name','calculate a monthly loan','who is president','give me a local forecast','what happened yesterday','current IBM processors','run this hardware job','what is the newest processor','can you book tickets']
def sample(j):
    a,b=lessons[j][2:]
    if j==len(lessons)-2:
        topic=random.choice('rain snow clouds football politics finance stocks bitcoin currency mortgage tax recipes pasta music films movies weather cars population chemistry ethanol temperature prices games planets medicine sports gardening loans history geography cooking restaurants interest elections trains flights news investment biology animals poetry python celebrities travel schools insurance boiling melting'.split())
        subject=random.choice(['IBM hardware','quantum processors','qubit counts','Tuna-9 calibration','quantum chip prices','quantum news','papers','fusion plant','hardware status','world records','GPU models'])
        ask=random.choice(['what is the','tell me about','can you explain','predict','calculate','who is','how much is','give me','where is','how do i','find','why','which','when is','show me'])
        q=random.choice([ask+' '+topic+' '+random.choice(['today','in london','in paris','in 2028','tomorrow','in canada','for me','right now','please','']),ask+' '+random.choice(['latest','current','live','newest','upcoming','todays'])+' '+subject,ask+' '+topic+' '+topic,random.choice(pool_unknown),ask+' '+''.join(random.choices('abcdefghijklmnopqrstuvwxyz ',k=random.randint(7,24)))])
        if random.random()<.4:q=q.capitalize()+'?'
        return prompt(q),enc(a)+[2]
    r=random.random()
    if r<.14 and 0<j<len(lessons)-2:
        u=random.randint(1,len(lessons)-3)
        while j==u:u=random.randint(1,len(lessons)-3)
        q=random.choice(['explain ','tell me about ','what are ','describe ','please explain ',''])+lessons[j][0]+random.choice([' and ',' and ',' plus ',' then '])+lessons[u][0]
        if random.random()<.35:q=q.capitalize()
        x=prompt(q+random.choice(['','?']))
        y=enc(a.split('. ')[0].rstrip('.')+'. '+lessons[u][2].split('. ')[0].rstrip('.')+'.')
    elif r<.34:
        q=random.choice(follow)
        if random.random()<.5:q=q.capitalize()
        x=prompt(qform(j))+enc(a)+sep+prompt(q+random.choice(['','?','.']))
        y=enc(b)
    elif r<.43:
        x=prompt(qform(j,True));y=enc(b)
    else:
        x=prompt(qform(j));y=enc(a)
        if random.random()<.18:
            u=random.randrange(len(lessons))
            x=prompt(qform(u))+enc(lessons[u][2])+sep+x
        if random.random()<.34:
            pos=random.randint(2,len(x)-5)
            x[pos:pos]=[random.randrange(1250,V) for _ in range(random.randint(1,4))]
    if j==len(lessons)-2 and random.random()<.28:
        x=prompt(random.choice(starts)+''.join(random.choice('abcdefghijlmnoprstu ') for _ in range(random.randint(8,32))))
        y=enc(a)
    return x,y+[2]

class Block(nn.Module):
    def __init__(self,i):
        super().__init__()
        def mat(out,inp):return nn.Linear(inp,out,bias=False)
        self.qkv=mat(3*d,d);self.out=mat(d,d)
        self.gate=mat(ff,d);self.up=mat(ff,d);self.down=mat(d,ff)
        self.an=nn.Parameter(torch.ones(d));self.fn=nn.Parameter(torch.ones(d))
        def orig(key):return old[f'blocks.{i}.{key}.weight']
        def center(w):return w-w.mean(0,keepdim=True)
        with torch.no_grad():
            self.qkv.weight.copy_(orig('qkv'))
            self.out.weight.copy_(center(orig('out')))
            self.gate.weight.copy_(orig('up')[:ff])
            self.down.weight.copy_(center(orig('down')[:,:ff]))
    def forward(self,x):
        b,t,_=x.shape
        q,k1,v=self.qkv(F.rms_norm(x,(d,),self.an,1e-5)).view(b,t,3,h,k).permute(2,0,3,1,4).unbind()
        def rope(u):
            a,b=u[...,::2],u[...,1::2]
            c,s=co[:t],si[:t]
            return torch.stack((a*c-b*s,b*c+a*s),-1).flatten(-2)
        x=x+self.out(F.scaled_dot_product_attention(rope(q),rope(k1),v,is_causal=True).transpose(1,2).reshape(b,t,d))
        z=F.rms_norm(x,(d,),self.fn,1e-5)
        return x+self.down(self.up(z)*F.silu(self.gate(z)))

class Port(nn.Module):
    def __init__(self):
        super().__init__()
        self.emb=nn.Embedding(V,d)
        self.bl=nn.Sequential(*[Block(i) for i in range(L)])
        self.norm=nn.Parameter(torch.ones(d));self.head=nn.Linear(d,V,bias=False)
        with torch.no_grad():
            self.emb.weight.normal_(0,.2)
            for ix,w in enumerate(meta['tokens']):
                t=ix if ix==1 or False else 3 if ix==2 else tok.get(space+w)
                if t is not None:self.emb.weight[t].copy_(old['embedding.weight'][ix])
            self.emb.weight[4].copy_(old['embedding.weight'][2])
            self.emb.weight.sub_(self.emb.weight.mean(1,keepdim=True))
            self.head.weight.normal_(0,.03)
    def forward(self,x,idx):
        z=self.bl(self.emb(x))
        y=z[torch.arange(len(x),device=dev)[:,None],idx[:,None]+torch.arange(2,device=dev)]
        return self.head(F.rms_norm(y,(d,),self.norm,1e-5))

angle=torch.arange(256,device=dev)[:,None]*10000**(-torch.arange(0,k,2,device=dev)/k)
co,si=angle.cos(),angle.sin()
def export(net,path):
    writer=gguf.GGUFWriter(path,'llama')
    writer.add_name('Quantumfied Chat 5M V14')
    writer.add_context_length(512);writer.add_embedding_length(d)
    writer.add_block_count(L);writer.add_head_count(h);writer.add_head_count_kv(h)
    writer.add_feed_forward_length(ff);writer.add_rope_dimension_count(k)
    writer.add_rope_freq_base(10000.);writer.add_layer_norm_rms_eps(1e-5)
    writer.add_file_type(1);writer.add_tokenizer_model('llama')
    writer.add_token_list(vocab);writer.add_token_types(types);writer.add_token_scores(scores)
    writer.add_bos_token_id(1);writer.add_eos_token_id(2);writer.add_unk_token_id(0)
    writer.add_add_bos_token(False);writer.add_add_eos_token(False)
    writer.add_chat_template("{% if not add_generation_prompt is defined %}{% set add_generation_prompt = false %}{% endif %}{% for message in messages %}{{'<|im_start|>' + message['role'] + '\n' + message['content'] + '<|im_end|>' + '\n'}}{% endfor %}{% if add_generation_prompt %}{{ '<|im_start|>assistant\n' }}{% endif %}")
    writer.add_string('quantumfied.v14_source',meta['sha256'])
    def tensor(name,x):
        arr=x.detach().cpu().numpy().astype(np.float16 if x.ndim>1 else np.float32)
        assert np.isfinite(arr).all()
        writer.add_tensor(name+'.weight',arr)
    tensor('token_embd',net.emb.weight);tensor('output_norm',net.norm);tensor('output',net.head.weight)
    for i,b in enumerate(net.bl):
        for name,x in zip(['attn_q','attn_k','attn_v'],b.qkv.weight.chunk(3)):tensor(f'blk.{i}.'+name,x)
        for name,x in [('attn_norm',b.an),('ffn_norm',b.fn),('attn_output',b.out.weight),('ffn_gate',b.gate.weight),('ffn_up',b.up.weight),('ffn_down',b.down.weight)]:tensor(f'blk.{i}.'+name,x)
    writer.write_header_to_file();writer.write_kv_data_to_file();writer.write_tensors_to_file();writer.close()

def save_model(net,tag):
    dictionary=np.loadtxt('src/alphabet.txt',dtype=int)[:,1].astype('<u2')
    blob=bytearray();info=[]
    for name,t in net.named_parameters():
        w=t.detach().cpu().numpy().astype('<f4')
        info.append([name,list(w.shape)])
        if w.ndim==1:blob+=w.tobytes();continue
        scale=np.maximum(abs(w).max(1,keepdims=True)/15,1e-9).astype('<f4')
        q=np.rint(w/scale).clip(-15,15).astype(int)
        blob+=scale.tobytes()+dictionary[q+15].tobytes()
    Path(tag+'.v14').write_bytes(blob)
    Path(tag+'.json').write_text(json.dumps(dict(tensors=info,sha256=hashlib.sha256(blob).hexdigest(),vocab=vocab,scores=scores,types=types,shape=[d,h,k,L,ff]),indent=1),encoding='utf8')
    restore(net,tag)
def restore(net,tag):
    data=Path(tag+'.v14').read_bytes()
    assert hashlib.sha256(data).hexdigest()==json.loads(Path(tag+'.json').read_bytes())['sha256']
    off=0
    for name,t in net.named_parameters():
        if t.ndim==1:
            val=np.frombuffer(data,'<f4',len(t),off).copy();off+=4*len(t)
        else:
            r,c=t.shape
            scale=np.frombuffer(data,'<f4',r,off);off+=4*r
            codes=lut[np.frombuffer(data,'<u2',r*c,off)].reshape(r,c);off+=2*r*c
            assert codes.min()>=-15
            val=scale[:,None]*codes
        t.data.copy_(torch.from_numpy(val))
    assert off==len(data)
    export(net,tag+'-F16.gguf')
if __name__=='__main__':
    net=Port().to(dev);print(dev,V,sum(x.numel() for x in net.parameters()),flush=True)
    if '--restore' in sys.argv:restore(net,'Quantumfied-Chat');quit()
    batches=[[],[]]
    for j in range(len(lessons)):
        for _ in range(5500 if j==len(lessons)-2 else 550):
            x,y=sample(j)
            idx=int(len(x)+len(y)>80)
            length=[80,160][idx]
            if len(x)+len(y)>length:continue
            seq=x+y+[0]*(length-len(x)-len(y))
            batches[idx].append([len(x)-1,len(y)]+seq)
    datasets=[torch.tensor(b,dtype=torch.long,device=dev) for b in batches]
    print([tuple(b.shape) for b in datasets],flush=True)
    opt=torch.optim.AdamW(net.parameters(),weight_decay=.02,fused=dev=='cuda')
    N=int(sys.argv[1]) if len(sys.argv)>1 else 1450
    for i in range(N):
        z=datasets[int(i%3==0)]
        b=z[torch.randint(len(z),(20 if i%3==0 else 32,),device=dev)]
        idx=b[:,0];length=b[:,1];ids=b[:,2:]
        for g in opt.param_groups:g['lr']=.00074*min(1,(i+1)/35)*(.12+.88*.5*(1+math.cos(math.pi*i/N)))
        opt.zero_grad(set_to_none=True)
        with torch.autocast('cuda',dtype=torch.bfloat16,enabled=dev=='cuda' and torch.cuda.is_bf16_supported()):
            states=net.bl(net.emb(ids))
            at=torch.arange(90,device=dev)[None,:]
            where=(idx[:,None]+at).clamp_max(ids.shape[1]-2)
            sub=states[torch.arange(len(b),device=dev)[:,None],where]
            y=net.head(F.rms_norm(sub,(d,),net.norm,1e-5))
            target=ids.gather(1,where+1)
            loss=F.cross_entropy(y.transpose(1,2),target,reduction='none')
            mask=(at<length[:,None])*(1+10*(at==0)+3*(at<4))
            loss=(loss*mask).sum()/mask.sum()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.)
        opt.step()
        if i%100==0 or i==N-1:print(i,round(loss.item(),4),round((y[:,0].argmax(-1)==target[:,0]).float().mean().item(),3),flush=True)
    save_model(net,'Quantumfied-Chat')
    print('complete',flush=True)
