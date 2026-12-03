import importlib.util
import json
import os
import plistlib
from pathlib import Path
import pytest

spec = importlib.util.spec_from_file_location('register_mac_app', Path(__file__).resolve().parents[1] / 'scripts/register_mac_app.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def test_mac_bundle_has_real_protocol_registration_and_source(tmp_path):
    if os.name == 'nt':
        pytest.skip('Mac 앱 번들의 심볼릭 링크는 Unix CI에서 확인')
    source = tmp_path / 'desktop/node_modules/electron/dist/Electron.app/Contents'
    (source / 'Resources').mkdir(parents=True)
    (source / 'Info.plist').write_bytes(plistlib.dumps({'CFBundleExecutable': 'Electron'}))
    target = module.prepare(tmp_path, tmp_path / 'desktop/build/Phew Go.app', 'http://127.0.0.1:8781')
    info = plistlib.loads((target / 'Contents/Info.plist').read_bytes())
    assert info['CFBundleURLTypes'][0]['CFBundleURLSchemes'] == ['phewgo']
    assert info['NSPrincipalClass'] == 'AtomApplication'
    assert (target / 'Contents/Resources/app').resolve() == tmp_path / 'desktop'
    assert json.loads((target / 'Contents/Resources/phew-launch.json').read_text())['apiUrl'] == 'http://127.0.0.1:8781'
    custom_hcu = tmp_path / 'custom-hcu'
    assert module.prepare(tmp_path, target, 'http://127.0.0.1:8781', custom_hcu) == target
    assert json.loads((target / 'Contents/Resources/phew-launch.json').read_text())['hcuDir'] == str(custom_hcu)
