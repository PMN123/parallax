"""Verify a locally built archive against this reviewed tree before running anything in it."""
import sys
sys.dont_write_bytecode = True
import argparse
import os
import posixpath
import re
import subprocess
import tarfile
import tempfile
from pathlib import Path, PurePosixPath
from package import ROOT, contents, digest, encode

def check(ok, message):
    if not ok:
        raise ValueError(message)

def run(base, cmd, temp):
    env = {'PATH':os.environ['PATH'], 'TMPDIR':str(temp), 'PYTHONDONTWRITEBYTECODE':'1'}
    proc = subprocess.run(cmd, cwd=base, env=env, text=True, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT, timeout=90)
    if proc.returncode:
        raise RuntimeError(proc.stdout[-1200:])
    print(proc.stdout.strip())

def inspect(files):
    patterns = [rb'-----BEGIN [A-Z ]*PRIVATE KEY',rb'\b(?:github_pat_|gh[pousr]_|AKIA|sk-live-)[a-zA-Z0-9_-]{16,}',
                rb'/U'+rb'sers/[^/\s]+/',rb'[\w.+-]+@[\w.-]+\.(?:com|edu|org|net)\b']
    for name,data in files.items():
        for pattern in patterns:
            check(not re.search(pattern,data), 'Review private marker in '+name)
        if name.endswith('.md'):
            links=re.findall(r'\]\(([^ )]+)\)',data.decode())
        elif name in ['index.html','Parallax.html']:
            links=re.findall(r'(?:href|src|poster)="([^"]+)"',data.decode().split('<script')[0])
        else:
            continue
        for link in links:
            if link.startswith(('https://','http://','#','data:')):
                continue
            dest=PurePosixPath(name).parent/link.split('#')[0]
            check(posixpath.normpath(str(dest)) in files, 'Unresolved link in '+name+' to '+link)
    print('PASS · local links and private marker scan')

def verify(keep):
    files=contents()
    path=ROOT/'parallax.tar.gz'
    check(not path.is_symlink(), 'Linked archive')
    data=path.read_bytes()
    sha=digest(data)
    check((ROOT/'parallax.sha256').read_text()==sha+'  parallax.tar.gz\n','Checksum mismatch')
    check(encode(files)==data,'Rebuild differs from the local archive')
    print('SHA-256',sha)
    inspect(files)
    with tarfile.open(path,'r:gz') as tar:
        members=tar.getmembers()
        check([m.name for m in members]==['parallax/'+name for name in sorted(files)],'Unexpected file list')
        for m in members:
            name=m.name[len('parallax/'):]
            expected=files[name]
            check(m.isfile() and not m.linkname and m.size==len(expected) and m.uid==m.gid==m.mtime==0
                  and m.mode==(0o755 if name.endswith('.sh') else 0o644),'Unsafe metadata')
            check(tar.extractfile(m).read()==expected,'Unexpected data '+name)
    print('PASS ·',len(files),'allowlisted regular files, metadata, manifest and source bytes')
    with tempfile.TemporaryDirectory(prefix='.state-test-release-',dir=ROOT) as tmp:
        temp=Path(tmp)
        base=temp/'parallax'
        # Reconstruct only bytes that matched each checked archive member.
        with tarfile.open(path,'r:gz') as tar:
            for m in tar:
                target=temp/m.name
                check(m.name in {'parallax/'+name for name in files} and m.isfile(),'Archive changed')
                target.parent.mkdir(parents=True,exist_ok=True)
                payload=tar.extractfile(m).read()
                check(payload==files[m.name.split('/',1)[1]],'Archive changed')
                target.write_bytes(payload)
                target.chmod(m.mode)
        for cmd in [['node','tools/smoke.mjs'],['node','tools/audit.mjs'],['node','tools/replay.mjs'],
                    ['node','build.mjs'],[sys.executable,'tools/package.py']]:
            run(base,cmd,temp)
        check((base/'parallax.tar.gz').read_bytes()==data,'Extracted rebuild differs')
        for output in ['parallax.tar.gz','parallax.sha256']:
            (base/output).unlink()
        check({str(p.relative_to(base)) for p in base.rglob('*') if p.is_file()}==set(files),'Unexpected outputs')
        check(all((base/name).read_bytes()==value for name,value in files.items()),'Extracted changes')
        print('PASS · extracted HTML and package rebuilt byte-for-byte. No live service contacted.')
        if keep:
            dest=ROOT/'validation'/sha[:16]/'parallax'
            check(dest.resolve()==dest,'Linked destination')
            if dest.exists():
                check(not any(p.is_symlink() for p in dest.rglob('*')) and
                      {str(p.relative_to(dest)) for p in dest.rglob('*') if p.is_file()}==set(files)
                      and all((dest/name).read_bytes()==value for name,value in files.items()),'Destination occupied')
            else:
                dest.parent.mkdir(parents=True,exist_ok=True)
                base.rename(dest)
            print('Clean source:',dest.relative_to(ROOT))
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--keep',action='store_true',help='retain clean tree under validation')
    verify(parser.parse_args().keep)
