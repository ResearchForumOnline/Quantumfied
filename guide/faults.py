"""Exhaustive codeword test and fixed-weight injection on an in-memory copy."""
from pathlib import Path
import json,subprocess,sys,hashlib,itertools
import numpy as np
d=Path(__file__).resolve().parent
z=str(Path(sys.argv[1]).resolve())
def run(name):return subprocess.check_output([z,'run',str(d.parent/'engine'/(name+'.zmb'))]).decode().splitlines()
assert __debug__
words={int(s.split()[1]) for s in run('vocabulary')}
assert len(words)==31
info=json.loads((d/'config.json').read_bytes())
clean=(d/'guide.v14').read_bytes()
assert hashlib.sha256(clean).hexdigest()==info['sha256']
def flips(width):return np.array([(1<<a)^(1<<b) for a,b in itertools.combinations(range(width),2)],dtype='<u2')
masks=flips(14)
lookup=np.zeros(16384,dtype='<u2')
for s in run('repairmap'):
    bad,good=map(int,s.split())
    assert good in words and (bad^good).bit_count()==2 and not lookup[bad]
    lookup[bad]=good
assert np.count_nonzero(lookup)==31*91
assert all((lookup[w^masks]==w).all() for w in words)
minimum=min((a^b).bit_count() for a,b in itertools.combinations(words,2))
tm=flips(15)
# Majority fails if the two flips hit copies of the same logical bit.
bad=((tm & (tm>>5))|(tm & (tm>>10)))!=0
assert bad.sum()==15
assert run('resilience')==['V14 2821 2821 2821','REPEAT 2790 3255']
repaired=bytearray(clean)
o=n=fail=0
for name,r,c in info['arrays']:
    o+=4*r
    row=np.frombuffer(repaired,'<u2',r*c,o)
    assert set(map(int,np.unique(row)))<=words
    flips_here=masks[(np.arange(r*c)+n)%len(masks)]
    row^=flips_here
    assert np.all(lookup[row]!=0)
    row[:]=lookup[row]
    fail+=int(bad[(np.arange(r*c)+n)%len(tm)].sum())
    o+=2*r*c;n+=r*c
assert n==info['parameters'] and o==len(clean) and repaired==clean
res=dict(minimum_distance=minimum,words=n,v14_failures=0,repetition_failures=fail,v14_equal=clean==repaired,scales_injected=False,full_model_bytes=o,v14_two_bit_cases=2821,repetition_correct=2790,repetition_two_bit_cases=3255)
print(res)
if len(sys.argv)>2:Path(sys.argv[2]).write_text(json.dumps(res,indent=2)+'\n',encoding='utf8',newline='\n')
