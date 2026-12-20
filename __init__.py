"""Project Board: the project_board tool, so the agent can read and update the same board the dashboard page shows."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path
from typing import Any

try:  # inside Hermes
    from tools.registry import tool_error, tool_result
except ImportError:  # local tests
    def tool_result(data: Any) -> str:
        return json.dumps({'ok': True, 'result': data}, ensure_ascii=False)

    def tool_error(message: str) -> str:
        return json.dumps({'ok': False, 'error': message}, ensure_ascii=False)

_spec = importlib.util.spec_from_file_location('project_board_store', Path(__file__).resolve().parent / 'board_store.py')
store = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(store)

PROJECT_BOARD_SCHEMA = {
    'description': (
        "Mahtab's project board (the 'Project Board' page in Hermes). Every project sits in one column: "
        "focus (max 3, worked on this week), maintenance (only urgent things), park (paused), idea (later). "
        "Use action 'list' to see the board before planning his day or a weekly review; 'update' to move a project "
        "(status) or change its goal / next_step / notes when he asks; 'touch' when a task of that project is done, "
        "to record activity; 'add' for a new project he names. Never move a project without his request. "
        "If moving into focus fails because 3 are already there, tell him and ask which one to move out."
    ),
    'parameters': {
        'type': 'object',
        'properties': {
            'action': {'type': 'string', 'enum': ['list', 'update', 'touch', 'add']},
            'project': {'type': 'string', 'description': "Project id or name (for update/touch), e.g. 'trioxen' or 'InstituteManage'."},
            'status': {'type': 'string', 'enum': list(store.STATUSES)},
            'area': {'type': 'string', 'enum': list(store.AREAS), 'description': 'own business, office job or personal'},
            'name': {'type': 'string', 'description': 'Project name (add, or rename with update).'},
            'emoji': {'type': 'string'},
            'goal': {'type': 'string', 'description': "This month's goal, one line."},
            'next_step': {'type': 'string', 'description': 'The very next concrete step, one line.'},
            'notes': {'type': 'string'},
            'note': {'type': 'string', 'description': 'For touch: what was done, one line.'},
        },
        'required': ['action'],
        'additionalProperties': False,
    },
}

FIELDS = ('status', 'area', 'name', 'emoji', 'goal', 'next_step', 'notes')


def _handle_project_board(args: dict, **kwargs: Any) -> str:
    action = (args or {}).get('action')
    fields = {k: args[k] for k in FIELDS if args.get(k) is not None}
    try:
        if action == 'list':
            return tool_result(store.summary())
        if action == 'add':
            return tool_result(store.add(fields))
        if not args.get('project'):
            return tool_error('project is required for update and touch')
        if action == 'update':
            return tool_result(store.update(args['project'], fields))
        if action == 'touch':
            return tool_result(store.touch(args['project'], args.get('note', '')))
        return tool_error('action must be list, update, touch or add')
    except store.BoardError as exc:
        return tool_error(str(exc))


def register(ctx: Any) -> None:
    ctx.register_tool(
        name='project_board',
        toolset='project_board',
        schema=PROJECT_BOARD_SCHEMA,
        handler=_handle_project_board,
        description="Read and update Mahtab's project board (focus / maintenance / park / idea).",
    )
