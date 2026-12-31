"""Build the public source tree from an explicit list. No directory walks or git history."""
from pathlib import Path
from hashlib import sha256
from io import BytesIO
import gzip
import tarfile

ROOT = Path(__file__).resolve().parent.parent
FILES = """
README.md METHOD.md DEMO.md DEPLOY.md GATEWAY.md
index.html Parallax.html build.mjs server.mjs gateway.mjs feed.mjs
src/agent.mjs src/bench.mjs src/page.mjs src/watchlist.mjs
web/shell.html web/sky.mjs web/ui.mjs web/flow.mjs web/style.css web/tour.html
deploy/install.sh deploy/start.sh
data/nasa-4851.jpg data/demo.csv data/observations.csv data/recorded.csv data/first-nine.csv data/watchlist.json
test/agent.test.mjs test/benchmark.test.mjs test/gateway.test.mjs test/server.test.mjs test/replay.test.mjs test/feed.test.mjs test/receipt.test.mjs
tools/benchmark.mjs tools/measure.mjs tools/audit.mjs tools/browser.cjs tools/player.cjs tools/tour.cjs
tools/package.py tools/verify.py tools/smoke.mjs tools/replay.mjs tools/proof.mjs
evidence/CHECKS.md evidence/recorded.json evidence/browser-run.json evidence/browser.txt evidence/metrics.json
evidence/tests.txt evidence/measured.md evidence/review.md evidence/audit.txt evidence/replay.json evidence/sprite.json
evidence/walkthrough.mp4 evidence/walkthrough.vtt evidence/walkthrough.srt evidence/poster.jpg
evidence/measured.png evidence/measured-mobile.png evidence/connector.png evidence/player.png evidence/player.txt
""".split()
IGNORE = b""".parallax/
.state-test-*/
validation/
.env
.env.*
*.pem
*.key
node_modules/
__pycache__/
*.tar.gz
parallax.sha256
evidence/local-run.*
.DS_Store
"""
ATTR = b"""* text=auto eol=lf
*.png binary
*.jpg binary
*.mp4 binary
"""

def digest(data):
    return sha256(data).hexdigest()

def contents(root=ROOT):
    result = {'.gitignore': IGNORE, '.gitattributes': ATTR}
    for name in FILES:
        path = root / name
        if name in result or path.resolve() != path or not path.is_file() or not path.stat().st_size:
            raise ValueError('Missing, duplicate, empty or linked input: ' + name)
        result[name] = path.read_bytes()
    if result['data/observations.csv'] != result['data/recorded.csv']:
        raise ValueError('For this release the watched file must be the frozen public reference')
    manifest = ''.join(digest(data)+'  '+name+'\n' for name, data in sorted(result.items()))
    result['SHA256SUMS'] = manifest.encode()
    return result

def encode(files):
    buf = BytesIO()
    with gzip.GzipFile(filename='',fileobj=buf, mode='wb', compresslevel=9, mtime=0) as gz:
        with tarfile.open(fileobj=gz,mode='w',format=tarfile.USTAR_FORMAT) as archive:
            for name,data in sorted(files.items()):
                meta = tarfile.TarInfo('parallax/'+name)
                meta.size = len(data)
                meta.mode = 0o755 if name.endswith('.sh') else 0o644
                archive.addfile(meta,BytesIO(data))
    return buf.getvalue()

def build():
    files = contents()
    archive = encode(files)
    checksum = digest(archive)+'  parallax.tar.gz'
    for name, data in [('parallax.tar.gz',archive), ('parallax.sha256',(checksum+'\n').encode())]:
        path = ROOT / name
        if path.is_symlink():
            raise ValueError('Linked output')
        path.write_bytes(data)
    print(len(files),'regular files,',len(archive),'bytes')
    print(checksum)

if __name__ == '__main__':
    build()
