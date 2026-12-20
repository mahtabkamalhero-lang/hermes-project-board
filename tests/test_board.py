"""Board store, the agent tool and the dashboard API, against a temporary HERMES_HOME."""

import importlib.util
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(autouse=True)
def home(tmp_path, monkeypatch):
    monkeypatch.setenv('HERMES_HOME', str(tmp_path))
    return tmp_path


@pytest.fixture
def store():
    return _load('store_under_test', ROOT / 'board_store.py')


def test_first_load_seeds_the_projects_and_writes_the_file(store, home):
    board = store.load()
    assert (home / 'project-board' / 'board.json').exists()
    ids = [p['id'] for p in board['projects']]
    assert 'institutemanage' in ids and 'trioxen' in ids
    assert sum(p['status'] == 'focus' for p in board['projects']) <= 3


def test_focus_is_limited_to_three(store):
    store.update('makeidbd', {'status': 'focus'})  # third
    with pytest.raises(store.BoardError, match='ফোকাসে আগে থেকেই 3টা'):
        store.update('trioxen', {'status': 'focus'})
    store.update('office', {'status': 'maintenance'})
    assert store.update('trioxen', {'status': 'focus'})['status'] == 'focus'


def test_update_finds_by_name_and_rejects_bad_values(store):
    p = store.update('InstituteManage', {'next_step': 'SW campaign chalu', 'goal': 'mashe 20 lead'})
    assert p['id'] == 'institutemanage' and p['next_step'] == 'SW campaign chalu'
    with pytest.raises(store.BoardError):
        store.update('trioxen', {'status': 'done'})
    with pytest.raises(store.BoardError, match='কোনো প্রজেক্ট নেই'):
        store.update('nope', {'goal': 'x'})
    with pytest.raises(store.BoardError, match='একাধিক'):
        store.update('manage', {'goal': 'x'})  # smanage, mmanage, cmanage, InstituteManage...


def test_add_touch_archive(store):
    p = store.add({'name': 'YouTube channel', 'emoji': '📺'})
    assert p['id'] == 'youtube-channel' and p['status'] == 'idea'
    store.touch('youtube-channel', 'prothom video script')
    board = store.load()
    yt = next(x for x in board['projects'] if x['id'] == 'youtube-channel')
    assert yt['last_activity'] and yt['last_note'] == 'prothom video script'
    store.archive('youtube-channel')
    assert 'youtube-channel' not in [r['id'] for col in store.summary()['columns'].values() for r in col]
    assert any(x['id'] == 'youtube-channel' for x in store.load()['projects'])  # kept in the file


def test_file_is_valid_json_with_bangla_kept(store, home):
    store.update('office', {'goal': 'বুধবারের রিপোর্ট'})
    raw = (home / 'project-board' / 'board.json').read_text(encoding='utf-8')
    assert 'বুধবারের রিপোর্ট' in raw
    json.loads(raw)


def test_agent_tool(home):
    plugin = _load('plugin_under_test', ROOT / '__init__.py')
    out = json.loads(plugin._handle_project_board({'action': 'list'}))
    assert out['ok'] and 'focus' in out['result']['columns']
    moved = json.loads(plugin._handle_project_board({'action': 'update', 'project': 'trioxen', 'status': 'idea'}))
    assert moved['result']['status'] == 'idea'
    refused = json.loads(plugin._handle_project_board({'action': 'update', 'project': 'cmanage', 'status': 'focus'}))
    assert refused['ok'] is True or 'ফোকাস' in refused.get('error', '')
    missing = json.loads(plugin._handle_project_board({'action': 'touch'}))
    assert missing['ok'] is False

    registered = {}

    class Ctx:
        def register_tool(self, **kw):
            registered.update(kw)

    plugin.register(Ctx())
    assert registered['name'] == 'project_board' and registered['schema']['parameters']['required'] == ['action']


def test_dashboard_api(home):
    fastapi = pytest.importorskip('fastapi')
    from fastapi.testclient import TestClient

    api = _load('api_under_test', ROOT / 'dashboard' / 'plugin_api.py')
    app = fastapi.FastAPI()
    app.include_router(api.router, prefix='/api/plugins/project-board')
    c = TestClient(app)

    board = c.get('/api/plugins/project-board/board').json()
    assert board['labels']['focus'] == 'ফোকাস'
    r = c.post('/api/plugins/project-board/projects/trioxen', json={'next_step': 'Meta review er uttor'})
    assert r.status_code == 200 and r.json()['next_step'] == 'Meta review er uttor'
    c.post('/api/plugins/project-board/projects/makeidbd', json={'status': 'focus'})
    r = c.post('/api/plugins/project-board/projects/cmanage', json={'status': 'focus'})
    detail = r.json()['detail']
    assert r.status_code == 400 and 'ফোকাস' in detail['bn'] and 'Focus already has' in detail['en']
    r = c.post('/api/plugins/project-board/projects', json={'name': 'Notun kaj', 'area': 'personal'})
    assert r.json()['area'] == 'personal'
    r = c.post('/api/plugins/project-board/projects/notun-kaj/archive')
    assert r.status_code == 200
    assert 'notun-kaj' not in [p['id'] for p in c.get('/api/plugins/project-board/board').json()['projects']]
    r = c.post('/api/plugins/project-board/order', json={'ids': ['trioxen', 'office']})
    assert r.json()['projects'][0]['id'] == 'trioxen'


def test_manifest_and_bundle():
    manifest = json.loads((ROOT / 'dashboard' / 'manifest.json').read_text(encoding='utf-8'))
    assert manifest['name'] == 'project-board' and manifest['entry'] == 'dist/index.js'
    js = (ROOT / 'dashboard' / 'dist' / 'index.js').read_text(encoding='utf-8')
    assert 'window.__HERMES_PLUGINS__.register("project-board"' in js


def test_every_profile_shares_one_board(store, home, monkeypatch):
    monkeypatch.setenv('HERMES_HOME', str(home / 'profiles' / 'im-marketing'))
    assert store.board_path() == home / 'project-board' / 'board.json'
    monkeypatch.setenv('PROJECT_BOARD_HOME', str(home / 'elsewhere'))
    assert store.board_path() == home / 'elsewhere' / 'board.json'


def test_desktop_plugin():
    js = (ROOT / 'desktop' / 'plugin.js').read_text(encoding='utf-8')
    assert "from '@hermes/plugin-sdk'" in js and 'export default' in js
    assert "id: 'project-board'" in js  # same id as the backend mount /api/plugins/project-board/
    assert 'ROUTES_AREA' in js and 'SIDEBAR_NAV_AREA' in js
    assert '<' + 'div' not in js  # loaded uncompiled: no JSX
