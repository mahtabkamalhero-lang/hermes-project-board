"""Local preview of the Project Board page, outside Hermes.

Runs the real dashboard/plugin_api.py routes, and serves a page that stands in for the Hermes plugin SDK
(React from esm.sh, Tailwind from its CDN, a few look-alike components). Data goes to preview/.home, not to Hermes.

    .venv\\Scripts\\python preview\\server.py   ->  http://127.0.0.1:8765
"""

import importlib.util
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
os.environ['HERMES_HOME'] = str(ROOT / 'preview' / '.home')

import uvicorn  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.responses import FileResponse  # noqa: E402

spec = importlib.util.spec_from_file_location('preview_api', ROOT / 'dashboard' / 'plugin_api.py')
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)

app = FastAPI()
app.include_router(api.router, prefix='/api/plugins/project-board')


@app.get('/')
def page():
    return FileResponse(ROOT / 'preview' / 'index.html')


@app.get('/bundle.js')
def bundle():
    return FileResponse(ROOT / 'dashboard' / 'dist' / 'index.js', media_type='text/javascript')


if __name__ == '__main__':
    uvicorn.run(app, host='127.0.0.1', port=8765, log_level='warning')
