"""Run in a clean checkout after npm ci. Build local archives only."""
import hashlib
import json
from pathlib import Path
import subprocess
import tarfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def run(*cmd):
    return subprocess.check_output(cmd, text=True).strip()


if run('git', 'status', '--porcelain'):
    raise SystemExit('Commit or set aside working tree changes before packaging.')
subprocess.run(['npm', 'run', 'prepublishOnly'], check=True)
pkg = json.loads(Path('package.json').read_text())
stem = pkg['name'] + '-' + pkg['version']
out = Path('dist/release') / stem
out.mkdir(parents=True, exist_ok=False)
info, = json.loads(run('npm', 'pack', '--ignore-scripts', '--offline', '--json', '--pack-destination', str(out)))
tgz = out / info['filename']
archive = out / (stem + '.zip')
with tarfile.open(tgz) as src, ZipFile(archive, 'x') as dst:
    for member in src.getmembers():
        path = Path(member.name).relative_to('package')
        if not member.isfile() or '..' in path.parts:
            raise ValueError(member.name)
        entry = ZipInfo(f"{pkg['name']}/{path.as_posix()}")
        entry.external_attr = 0o100644 << 16
        dst.writestr(entry, src.extractfile(member).read(), compress_type=ZIP_DEFLATED)
with (out / 'SHA256SUMS').open('x') as hashes:
    for file in [tgz, archive]:
        print(hashlib.sha256(file.read_bytes()).hexdigest(), ' ', file.name, sep='', file=hashes)
print(out)
