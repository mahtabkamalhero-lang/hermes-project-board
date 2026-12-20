"""Project Board storage: one JSON file shared by the dashboard page and the agent tool.

The file lives in the Hermes home (HERMES_HOME, else ~/.hermes) under project-board/board.json, outside the
plugin's own folder, so reinstalling the plugin never wipes the board and Hermes's own backup carries it.
Writes go through a temp file and os.replace, so a crash mid-write never leaves half a file.
"""

from __future__ import annotations

import json
import os
import re
import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

STATUSES = ('focus', 'maintenance', 'park', 'idea')
STATUS_LABELS_BN = {'focus': 'ফোকাস', 'maintenance': 'রক্ষণাবেক্ষণ', 'park': 'পার্ক', 'idea': 'আইডিয়া'}
AREAS = ('own', 'office', 'personal')
FOCUS_LIMIT = 3
EDITABLE = ('name', 'emoji', 'color', 'status', 'area', 'goal', 'next_step', 'notes')
MAX_TEXT = {'name': 60, 'emoji': 8, 'color': 20, 'goal': 300, 'next_step': 300, 'notes': 2000}

_lock = threading.Lock()


class BoardError(ValueError):
    """A bad request from the page or the agent: shown to them as is.

    str(error) is the Bangla text (what the agent and Telegram get); .en carries the same message in English for
    the page's English mode.
    """

    def __init__(self, bn: str, en: str | None = None):
        super().__init__(bn)
        self.bn = bn
        self.en = en or bn


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def board_path() -> Path:
    """One board for the whole Hermes install, whichever agent (profile) reads it.

    A profile's home is <root>/profiles/<name>; the board sits in <root>, so the page under any agent and every
    agent's project_board tool see the same projects. PROJECT_BOARD_HOME overrides the folder outright.
    """
    override = os.environ.get('PROJECT_BOARD_HOME')
    if override:
        return Path(override) / 'board.json'
    home = Path(os.environ.get('HERMES_HOME') or Path.home() / '.hermes')
    if home.parent.name == 'profiles':
        home = home.parent.parent
    return home / 'project-board' / 'board.json'


def _seed() -> dict[str, Any]:
    """The owner's projects as of 2026-12-20; status is a first suggestion the owner can change on the board."""
    now = _now()
    rows = [
        ('institutemanage', 'InstituteManage', '🎓', 'focus', 'own', 'Ad theke protimash lead ana, lead er druto uttor'),
        ('office', 'Office', '🏢', 'focus', 'office', ''),
        ('makeidbd', 'MakeIDBD (ID card)', '🪪', 'maintenance', 'own', ''),
        ('smanage', 'smanage (school, im360.online)', '🏫', 'maintenance', 'own', ''),
        ('mmanage', 'mmanage (madrasah.online)', '🕌', 'maintenance', 'own', ''),
        ('hermes', 'Hermes (assistant)', '🤖', 'maintenance', 'own', 'AWS e sthayi bhabe chalano'),
        ('personal', 'Personal', '🏠', 'maintenance', 'personal', ''),
        ('trioxen', 'Trioxen', '💬', 'park', 'own', ''),
        ('cmanage', 'cmanage (coaching)', '📚', 'idea', 'own', 'Live kora'),
    ]
    projects = [{'id': pid, 'name': name, 'emoji': emoji, 'color': '', 'status': status, 'area': area,
                 'goal': goal, 'next_step': '', 'notes': '', 'order': i, 'created_at': now, 'updated_at': now,
                 'last_activity': None} for i, (pid, name, emoji, status, area, goal) in enumerate(rows)]
    return {'version': 1, 'focus_limit': FOCUS_LIMIT, 'projects': projects, 'updated_at': now}


def load() -> dict[str, Any]:
    path = board_path()
    if not path.exists():
        board = _seed()
        _write(board)
        return board
    with path.open(encoding='utf-8') as f:
        return json.load(f)


def _write(board: dict[str, Any]) -> None:
    path = board_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    board['updated_at'] = _now()
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix='.board-', suffix='.json')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(board, f, ensure_ascii=False, indent=2)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def _find(board: dict[str, Any], key: str) -> dict[str, Any]:
    key = (key or '').strip().lower()
    for p in board['projects']:
        if p['id'] == key or p['name'].lower() == key:
            return p
    matches = [p for p in board['projects'] if key and key in p['name'].lower()]
    if len(matches) == 1:
        return matches[0]
    if len(matches) > 1:
        names = ', '.join(p['name'] for p in matches)
        raise BoardError(f'"{key}" একাধিক প্রজেক্টের সাথে মেলে: {names}', f'"{key}" matches several projects: {names}')
    raise BoardError(f'"{key}" নামে কোনো প্রজেক্ট নেই', f'No project named "{key}"')


def _clean(fields: dict[str, Any]) -> dict[str, Any]:
    out = {}
    for k, v in fields.items():
        if k not in EDITABLE or v is None:
            continue
        v = str(v).strip()
        if k == 'status' and v not in STATUSES:
            raise BoardError(f'অবস্থা হতে হবে: {", ".join(STATUSES)}', f'Status must be one of: {", ".join(STATUSES)}')
        if k == 'area' and v not in AREAS:
            raise BoardError(f'ধরন হতে হবে: {", ".join(AREAS)}', f'Area must be one of: {", ".join(AREAS)}')
        if k == 'name' and not v:
            raise BoardError('নাম খালি রাখা যাবে না', 'Name cannot be empty')
        out[k] = v[: MAX_TEXT.get(k, 300)]
    return out


def _check_focus(board: dict[str, Any], project: dict[str, Any], new_status: str) -> None:
    if new_status != 'focus' or project.get('status') == 'focus':
        return
    focused = [p['name'] for p in board['projects'] if p['status'] == 'focus']
    limit = board.get('focus_limit', FOCUS_LIMIT)
    if len(focused) >= limit:
        names = ', '.join(focused)
        raise BoardError(f'ফোকাসে আগে থেকেই {limit}টা প্রজেক্ট আছে ({names}). '
                         'একটাকে রক্ষণাবেক্ষণ বা পার্কে সরিয়ে তারপর নতুনটা ফোকাসে দিন।',
                         f'Focus already has {limit} projects ({names}). '
                         'Move one to Maintenance or Parked first, then bring the new one into Focus.')


def _slug(name: str, taken: set[str]) -> str:
    base = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-') or 'project'
    slug, n = base[:40], 2
    while slug in taken:
        slug, n = f'{base[:36]}-{n}', n + 1
    return slug


def add(fields: dict[str, Any]) -> dict[str, Any]:
    with _lock:
        board = load()
        data = _clean(fields)
        if 'name' not in data:
            raise BoardError('নতুন প্রজেক্টের নাম লাগবে', 'A new project needs a name')
        data.setdefault('status', 'idea')
        data.setdefault('area', 'own')
        project = {'id': _slug(data['name'], {p['id'] for p in board['projects']}), 'emoji': '📁', 'color': '',
                   'goal': '', 'next_step': '', 'notes': '', 'order': len(board['projects']),
                   'created_at': _now(), 'updated_at': _now(), 'last_activity': None}
        _check_focus(board, {'status': None}, data['status'])
        project.update(data)
        board['projects'].append(project)
        _write(board)
        return project


def update(key: str, fields: dict[str, Any]) -> dict[str, Any]:
    with _lock:
        board = load()
        project = _find(board, key)
        data = _clean(fields)
        if not data:
            raise BoardError('বদলানোর মতো কিছু দেওয়া হয়নি', 'Nothing to change was given')
        if 'status' in data:
            _check_focus(board, project, data['status'])
        project.update(data)
        project['updated_at'] = _now()
        _write(board)
        return project


def touch(key: str, note: str = '') -> dict[str, Any]:
    """Record that work happened on a project today (the agent calls this when a task of it is done)."""
    with _lock:
        board = load()
        project = _find(board, key)
        project['last_activity'] = _now()
        if note:
            project['last_note'] = str(note).strip()[:200]
        _write(board)
        return project


def reorder(ids: list[str]) -> dict[str, Any]:
    with _lock:
        board = load()
        rank = {pid: i for i, pid in enumerate(ids)}
        for p in board['projects']:
            p['order'] = rank.get(p['id'], len(rank) + p.get('order', 0))
        board['projects'].sort(key=lambda p: p['order'])
        _write(board)
        return board


def archive(key: str) -> dict[str, Any]:
    """No hard delete: an archived project leaves the board but stays in the file."""
    with _lock:
        board = load()
        project = _find(board, key)
        project['archived'] = True
        project['updated_at'] = _now()
        _write(board)
        return project


def summary(board: dict[str, Any] | None = None) -> dict[str, Any]:
    board = board or load()
    live = [p for p in board['projects'] if not p.get('archived')]
    return {
        'focus_limit': board.get('focus_limit', FOCUS_LIMIT),
        'columns': {s: [{'id': p['id'], 'name': p['name'], 'goal': p.get('goal', ''),
                         'next_step': p.get('next_step', ''), 'last_activity': p.get('last_activity')}
                        for p in live if p['status'] == s] for s in STATUSES},
        'updated_at': board.get('updated_at'),
    }
