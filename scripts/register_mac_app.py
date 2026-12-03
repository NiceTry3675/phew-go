"""설치된 Electron으로 시연용 Mac 앱 번들과 phewgo 주소 연결을 준비한다. 다운로드하지 않는다."""
import argparse
import json
import os
import plistlib
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlsplit


def prepare(root, target, api_url, hcu_dir=None):
    root, target = Path(root).resolve(), Path(target).resolve()
    source = root / 'desktop/node_modules/electron/dist/Electron.app'
    parsed = urlsplit(api_url)
    if parsed.scheme != 'https' and not (parsed.scheme == 'http' and parsed.hostname in ('localhost', '127.0.0.1')):
        raise ValueError('앱 서버 주소를 확인해 주세요.')
    if not source.is_dir():
        raise FileNotFoundError('Mac용 desktop/node_modules/electron이 필요합니다.')
    marker = target / 'Contents/Resources/phew-launch.json'
    if target.exists() and not marker.is_file():
        raise ValueError('기존의 다른 앱은 덮어쓰지 않습니다.')
    if not target.exists():
        shutil.copytree(source, target, symlinks=True)
    plist = target / 'Contents/Info.plist'
    info = plistlib.loads(plist.read_bytes())
    info.update(CFBundleIdentifier='com.phewgo.skillapp', CFBundleName='Phew Go', CFBundleDisplayName='Phew Go', NSPrincipalClass='AtomApplication',
                CFBundleURLTypes=[{'CFBundleURLName': 'Phew Go Skill App', 'CFBundleURLSchemes': ['phewgo'], 'CFBundleTypeRole': 'Editor'}])
    plist.write_bytes(plistlib.dumps(info))
    link = target / 'Contents/Resources/app'
    if link.is_symlink():
        if link.resolve() != root / 'desktop':
            link.unlink()
    elif link.exists():
        raise ValueError('앱의 기존 소스 폴더는 덮어쓰지 않습니다.')
    if not link.is_symlink():
        link.symlink_to(root / 'desktop', target_is_directory=True)
    marker.write_text(json.dumps({'apiUrl': api_url.rstrip('/'), 'hcuDir': str(Path(hcu_dir).expanduser().resolve() if hcu_dir else root / '.tools/Hybrid-Computer-Use')}, ensure_ascii=False), encoding='utf-8')
    return target


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--api-url', default='https://hack2026-team12.pre-skala.com')
    parser.add_argument('--hcu-dir', default=os.environ.get('PHEWGO_HCU_DIR'))
    args = parser.parse_args()
    if sys.platform != 'darwin':
        parser.error('Mac에서 실행해 주세요.')
    root = Path(__file__).resolve().parents[1]
    target = prepare(root, root / 'desktop/build/Phew Go.app', args.api_url, args.hcu_dir)
    # 소스는 저장소를 참조하므로 저장소를 이동하지 않는 한 최신 코드를 그대로 실행한다.
    subprocess.run(['codesign', '--force', '--deep', '--sign', '-', str(target)], check=True, capture_output=True)
    subprocess.run(['/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', '-f', str(target)], check=True)
    print(f'스킬 앱 등록 완료: {target}')


if __name__ == '__main__':
    main()
