"""Read-only provider contract. Live adapters must implement their own authorization."""
from copy import deepcopy
from pathlib import Path
from typing import Protocol
import hashlib
import json

FIXTURES = Path(__file__).resolve().parent / 'fixtures'
COLLECTIONS = {
    'departments': 'departments', 'people': 'people', 'programs': 'programs',
    'projects': 'projects', 'tasks': 'tasks', 'documents': 'documents',
    'emails': 'emails', 'email-threads': 'email_threads',
    'slack-channels': 'slack_channels', 'slack-messages': 'slack_messages',
    'files': 'local_files', 'keywords': 'keywords',
    'customer-requests': 'customer_requests', 'attendance': 'attendance',
}

class ProviderUnavailable(Exception):
    pass

class RecordNotFound(Exception):
    pass

class AssetIntegrityError(Exception):
    pass

class OfficeProvider(Protocol):
    def snapshot(self, scenario: str = 'base') -> dict: ...
    def scenarios(self) -> list[dict]: ...
    def asset(self, kind: str, record_id: str) -> tuple[Path, str]: ...

class FixtureProvider:
    def __init__(self, root: Path = FIXTURES):
        self.root = root.resolve()
        self._base = json.loads((self.root / 'dataset.json').read_text(encoding='utf-8'))
        self._scenarios = json.loads((self.root / 'scenarios.json').read_text(encoding='utf-8'))
        if self._base.get('meta', {}).get('synthetic') is not True:
            raise ValueError('The public demo provider accepts synthetic data only')
        self._validate_overlays()

    def _validate_overlays(self):
        permitted = {'tasks': {'end_date', 'status_at_baseline'}, 'projects': {'target_date'}}
        ids = set()
        for scene in self._scenarios:
            if scene['id'] in ids:
                raise ValueError('Duplicate scenario ID')
            ids.add(scene['id'])
            for patch in scene['changes']:
                kind = patch['collection']
                if kind not in permitted or not set(patch['set']) <= permitted[kind]:
                    raise ValueError('Unsupported scenario field')
                if not any(r['id'] == patch['id'] for r in self._base[kind]):
                    raise ValueError('Unknown scenario record')

    def scenarios(self):
        return deepcopy(self._scenarios)

    def snapshot(self, scenario='base'):
        scene = next((s for s in self._scenarios if s['id'] == scenario), None)
        if scene is None:
            raise RecordNotFound('Unknown scenario')
        data = deepcopy(self._base)
        for patch in scene['changes']:
            row = next(r for r in data[patch['collection']] if r['id'] == patch['id'])
            row.update(patch['set'])
        data['meta'].update(source='fixture', read_only=True, scenario=scenario,
                            scenario_label=scene['label'], hypothetical=scenario != 'base')
        return data

    def asset(self, kind, record_id):
        if kind == 'files':
            row = next((r for r in self._base['local_files'] if r['id'] == record_id), None)
            if row is None:
                raise RecordNotFound('Unknown file')
            directory = self.root / 'files'
            relative, expected, name = row['path'], row['sha256'], row['name']
        elif kind == 'emails':
            row = next((r for r in self._base['emails'] if r['id'] == record_id), None)
            if row is None:
                raise RecordNotFound('Unknown email')
            directory = self.root / 'emails'
            relative, expected, name = record_id + '.eml', row['eml_sha256'], record_id + '.eml'
        else:
            raise RecordNotFound('Unknown asset kind')
        candidate = (directory / relative).resolve()
        # Reject even manifest mistakes and links escaping the registered fixture directory.
        if not candidate.is_relative_to(directory.resolve()) or not candidate.is_file():
            raise AssetIntegrityError('Unavailable registered asset')
        if hashlib.sha256(candidate.read_bytes()).hexdigest() != expected:
            raise AssetIntegrityError('Registered asset checksum mismatch')
        return candidate, name
