"""Assemble the self-contained offline page using the ZMath Code preview."""
import base64
import hashlib
import json
from pathlib import Path
import sys

home = Path(__file__).resolve().parent
root = home.parent


def read(path):
    return path.read_text(encoding='utf8')


def dumps(value):
    return json.dumps(value, ensure_ascii=True).replace('</', '<\\/')


def build():
    runtime = root/'runtime'
    guide = root/'guide'
    meta = json.loads(read(guide/'config.json'))
    model = (guide/'guide.v14').read_bytes()
    if hashlib.sha256(model).hexdigest() != meta['sha256']:
        raise ValueError('Bundled V14 guide does not match guide/config.json.')
    # Stable ordering lets Linux and Windows reproduce the same release file.
    data = {
        'LM': meta,
        'MODEL': base64.b64encode(model).decode(),
        'CHIPBIN': base64.b64encode((root/'engine/transmon.zmb').read_bytes()).decode(),
        'CHIPHDL': '\n'.join(read(root/'hardware'/name) for name in ('four.v', 'frame.v', 'compact.v')),
        'SOURCE': {p.stem: read(p) for p in sorted((root/'engine').glob('*.zm'))
                   if p.name not in ('chip.zm', 'check.zm', 'planning.zm')},
        'NOTICES': '\n\n'.join(read(p) for p in sorted(runtime.glob('*.txt'))),
        'SNAPSHOT': json.loads(read(home/'snapshot.json')),
        'RECEIPTS': json.loads(read(home/'records.json')),
        'BINARY': base64.b64encode((runtime/'zmath.wasm').read_bytes()).decode()
    }
    parts = [f'const {name}={dumps(value)};' for name, value in data.items()]
    scripts = ('planning', 'run-plan', 'guide', 'chip', 'research', 'replay', 'terminal', 'evidence', 'weight-lab', 'weights', 'app')
    ui = [read(guide/'model.js')] + [read(home/(name+'.js')) for name in scripts]
    sections = {
        '<!--guide-->': read(home/'guide.html'),
        '<!--extras-->': ''.join(read(home/(name+'.html')) for name in ('chip', 'research', 'weights')),
        '/*RUNTIME*/': read(runtime/'wasm_exec.js'),
        '/*BUNDLE*/': '\n'.join(parts),
        '/*UI*/': '\n'.join(ui)
    }
    page = read(home/'template.html')
    for marker, text in sections.items():
        if page.count(marker) != 1:
            raise ValueError(f'Expected one template marker {marker}.')
        page = page.replace(marker, text)
    return page.encode('utf8')


if __name__ == '__main__':
    target = root/'Quantumfied.html'
    if sys.argv[1:] == ['--check']:
        if target.read_bytes() != build():
            raise SystemExit('Quantumfied.html is out of date. Run python ui/build.py.')
        print('Offline page matches its sources.')
    elif sys.argv[1:]:
        raise SystemExit('Usage: python ui/build.py [--check]')
    else:
        target.write_bytes(build())
