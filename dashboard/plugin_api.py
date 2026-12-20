"""Project Board: backend routes for the dashboard page, mounted at /api/plugins/project-board/.

The board itself is in ../board_store.py, shared with the agent tool (../__init__.py).
"""

from __future__ import annotations

import importlib.util
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Body, HTTPException

_spec = importlib.util.spec_from_file_location(
    'project_board_store', Path(__file__).resolve().parent.parent / 'board_store.py')
store = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(store)

router = APIRouter()


def _run(fn, *args):
    try:
        return fn(*args)
    except store.BoardError as exc:
        raise HTTPException(status_code=400, detail={'bn': exc.bn, 'en': exc.en}) from exc  # the page picks its language


@router.get('/board')
async def get_board() -> dict[str, Any]:
    board = store.load()
    board['projects'] = [p for p in board['projects'] if not p.get('archived')]
    board['labels'] = store.STATUS_LABELS_BN
    return board


@router.post('/projects')
async def add_project(fields: dict = Body(...)) -> dict[str, Any]:
    return _run(store.add, fields)


@router.post('/projects/{project_id}')
async def update_project(project_id: str, fields: dict = Body(...)) -> dict[str, Any]:
    return _run(store.update, project_id, fields)


@router.post('/projects/{project_id}/archive')
async def archive_project(project_id: str) -> dict[str, Any]:
    return _run(store.archive, project_id)


@router.post('/order')
async def reorder(ids: list[str] = Body(..., embed=True)) -> dict[str, Any]:
    return _run(store.reorder, ids)
