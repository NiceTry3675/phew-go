"""데스크톱 스킬과 공개 가능한 저장소 파일을 콕핏에 연결한다."""
import datetime
import json
import os
import re
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PREFIXES = ('cockpit/src/views/', 'cockpit/styles/', 'desktop/src/', 'desktop/skills/', 'app/office_demo/ui/')
EXTENSIONS = {'.js', '.css', '.html', '.md'}


def desktop_library():
    fallback = json.loads(Path(__file__).with_name('desktop-library.json').read_text(encoding='utf-8'))
    skills, examples = [], []
    for p in sorted((ROOT / 'desktop/skills').glob('*/SKILL.md')):
        markdown = p.read_text(encoding='utf-8')
        title = re.search(r'^  title:\s*(.+)$', markdown, re.M)
        grade = re.search(r'^  grade:\s*(.+)$', markdown, re.M)
        skills.append({'id': p.parent.name, 'title': title.group(1) if title else p.parent.name,
                       'grade': grade.group(1) if grade else '조회', 'markdown': markdown, 'bundled': True})
    for sid, title in [('recorded', '실제 기록 예시'), ('change-list', '고객 변경 목록 요청')]:
        folder = ROOT / 'desktop/teach/samples' / sid
        if (folder / 'record.json').is_file() and (folder / 'answers.json').is_file():
            examples.append({'id': sid, 'title': title, 'record': json.loads((folder / 'record.json').read_text(encoding='utf-8')),
                             'answers': json.loads((folder / 'answers.json').read_text(encoding='utf-8'))})
    return {'skills': skills or fallback['skills'], 'examples': examples or fallback['examples']}


def repository(path=''):
    files = []
    for prefix in PREFIXES:
        folder = ROOT / prefix
        if folder.is_dir():
            for p in folder.rglob('*'):
                if p.is_file() and not p.is_symlink() and p.suffix in EXTENSIONS and ROOT in p.resolve().parents and p.stat().st_size <= 256000:
                    name = p.relative_to(ROOT).as_posix()
                    if not any(part.startswith('.') for part in p.relative_to(ROOT).parts):
                        files.append(name)
    files.sort()
    if not path:
        return 200, {'files': files, 'source': '서버에 있는 저장소 파일'}
    if path not in files:
        return 404, {'error': 'not_found'}
    try:
        text = (ROOT / path).read_text(encoding='utf-8')
    except (OSError, UnicodeError):
        return 404, {'error': 'not_found'}
    return 200, {'path': path, 'text': text, 'lines': len(text.splitlines())}


class Skills:
    def __init__(self, store, path=None):
        self.store, self.path = store, Path(path) if path else None
        self.lock, self.rows = threading.Lock(), []
        if self.path and self.path.is_file():
            try:
                rows = json.loads(self.path.read_text(encoding='utf-8'))
                if isinstance(rows, list):
                    self.rows = [r for r in rows if isinstance(r, dict)]
            except (OSError, ValueError):
                pass

    def catalog(self, user):
        library = desktop_library()
        with self.lock:
            saved = [dict(r) for r in self.rows if r['owner'] == user or self.store.is_pm(user)]
        return 200, {'skills': library['skills'] + saved, 'examples': library['examples']}

    def save(self, body, user):
        absence = body.get('absence')
        if absence not in self.store.roles['owners']:
            return 400, {'error': 'bad_absence'}
        owner = self.store.roles['owners'][absence]
        if user != owner and not self.store.is_pm(user):
            return 403, {'error': 'not_yours'}
        sid, title, markdown, card = (body.get(k) for k in ('id', 'title', 'markdown', 'card'))
        if not isinstance(sid, str) or not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,63}', sid):
            return 400, {'error': 'bad_id'}
        if not all(isinstance(v, str) and v.strip() for v in (title, markdown, card)) or len(title) > 200 or len(markdown) > 48000 or len(card) > 80:
            return 400, {'error': 'bad_skill'}
        if not markdown.startswith(f'---\nname: {sid}\n') or not all(f'## {s}\n' in markdown for s in ('Allowed scope', 'Environment', 'Steps', 'Decision', 'Stop', 'Report')):
            return 400, {'error': 'bad_format'}
        with self.lock:
            old = next((r for r in self.rows if r['id'] == sid), None)
            if old and (old['owner'] != owner or old['card'] != card):
                return 409, {'error': 'name_taken'}
            if old and body.get('version') != old['version']:
                return 409, {'error': 'conflict'}
            row = {'id': sid, 'title': title, 'markdown': markdown, 'card': card, 'absence': absence, 'owner': owner,
                   'version': (old['version'] if old else 0) + 1, 'at': datetime.datetime.now(datetime.timezone.utc).isoformat()}
            rows = [r for r in self.rows if r['id'] != sid] + [row]
            if self.path:
                self.path.parent.mkdir(parents=True, exist_ok=True)
                tmp = self.path.with_suffix('.tmp')
                try:
                    tmp.write_text(json.dumps(rows, ensure_ascii=False), encoding='utf-8')
                    os.replace(tmp, self.path)
                except OSError:
                    return 503, {'error': 'save_failed'}
            self.rows = rows
        return 200, {'skill': row}
