"""Register the Windows panel for phewgo:// links; native recording remains Mac-only.

Electron is downloaded from its official release and SHA-256 checked. Runtime
files stay in LocalAppData, never in the repository or source submission.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def prepare_runtime():
    version = json.loads((ROOT/'desktop/package.json').read_text(encoding='utf-8'))['devDependencies']['electron']
    arch = 'arm64' if platform.machine().lower() in ('arm64', 'aarch64') else 'x64'
    target = Path(os.environ['LOCALAPPDATA'])/'PhewGo/runtime'/f'electron-{version}-{arch}'
    executable = target/'electron.exe'
    if executable.is_file() and (target/'phew-runtime.json').is_file():
        return executable
    asset = f'electron-v{version}-win32-{arch}.zip'
    base = f'https://github.com/electron/electron/releases/download/v{version}'
    with urllib.request.urlopen(base+'/SHASUMS256.txt', timeout=60) as response:
        sums = response.read().decode()
    digest = next(line.split()[0] for line in sums.splitlines() if line.split()[-1].lstrip('*') == asset)
    target.mkdir(parents=True, exist_ok=True)
    archive = target.parent/asset
    print('Downloading the verified Windows runtime outside the repository...', flush=True)
    urllib.request.urlretrieve(base+'/'+asset, archive)
    assert hashlib.sha256(archive.read_bytes()).hexdigest() == digest, 'Electron checksum mismatch'
    with zipfile.ZipFile(archive) as bundle:
        for member in bundle.namelist():
            if not (target/member).resolve().is_relative_to(target.resolve()):
                raise ValueError('Unexpected archive path')
        bundle.extractall(target)
    (target/'phew-runtime.json').write_text(json.dumps({'version':version,'sha256':digest}),encoding='utf-8')
    archive.unlink()
    return executable


def register(executable):
    import winreg
    # No command shell is involved. -- keeps the URI out of Electron's switches.
    command = f'"{executable}" "{ROOT / "desktop"}" -- "%1"'
    key = r'Software\Classes\phewgo'
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key) as protocol:
        winreg.SetValueEx(protocol, '', 0, winreg.REG_SZ, 'URL:Phew Go Skill App')
        winreg.SetValueEx(protocol, 'URL Protocol', 0, winreg.REG_SZ, '')
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key+r'\shell\open\command') as handler:
        winreg.SetValueEx(handler, '', 0, winreg.REG_SZ, command)
    return command


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--open', action='store_true', help='Open the skill panel after registration')
    args=parser.parse_args()
    if sys.platform != 'win32': parser.error('Run this setup on Windows.')
    executable=prepare_runtime()
    register(executable)
    print('Phew Go URL handler registered. Native recording and automation require Mac.')
    if args.open:
        env=os.environ.copy();env.pop('ELECTRON_RUN_AS_NODE',None)
        subprocess.Popen([str(executable),str(ROOT/'desktop'),'--','phewgo://skills'],env=env,
                         stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)


if __name__ == '__main__': main()
