# প্রজেক্ট বোর্ড — Hermes plugin

Mahtab-er সব প্রজেক্ট এক পাতায়: **ফোকাস** (একসাথে সর্বোচ্চ ৩টা), **রক্ষণাবেক্ষণ**, **পার্ক**, **আইডিয়া**।
Hermes dashboard-এ একটা নতুন ট্যাব, আর এজেন্টের জন্য `project_board` টুল — Telegram-এ "Trioxen park e rakho" বললে Hermes বোর্ড বদলায়।

## ফাইল

| ফাইল | কাজ |
|---|---|
| `board_store.py` | বোর্ডের ডেটা: `$HERMES_HOME/project-board/board.json` (প্লাগিন ফোল্ডারের বাইরে, তাই reinstall-এ হারায় না, Hermes-এর ব্যাকআপে যায়) |
| `__init__.py`, `plugin.yaml` | এজেন্ট টুল `project_board` (list / update / touch / add) |
| `dashboard/manifest.json` | ট্যাব: `/project-board`, Skills-এর পরে |
| `dashboard/dist/index.js` | পাতা (বাংলা, ড্র্যাগ করে সরানো, কার্ডে ক্লিক করে এডিট) — বিল্ড লাগে না |
| `dashboard/plugin_api.py` | `/api/plugins/project-board/` রুট (FastAPI) |
| `preview/` | Hermes ছাড়াই লোকালে দেখার জন্য |
| `tests/` | `pytest` |

## লোকালে

```powershell
python -m venv .venv; .venv\Scripts\python -m pip install pytest fastapi httpx uvicorn
.venv\Scripts\python -m pytest -q tests
.venv\Scripts\python preview\server.py   # http://127.0.0.1:8765
```

## Hermes-এ বসানো (নিজের সার্ভারে)

```bash
cp -r hermes-project-board ~/.hermes/plugins/project-board
hermes plugins enable project-board            # এজেন্ট টুল
curl -s http://127.0.0.1:<dashboard-port>/api/dashboard/plugins/rescan   # অথবা web UI রিস্টার্ট
```

## নিয়ম

- বোর্ড থেকে কিছু মুছে ফেলা হয় না: "আর্কাইভ" করলে বোর্ড থেকে সরে, `board.json`-এ থেকে যায়।
- ফোকাসে ৩টার বেশি নেওয়া যায় না — আগে একটা সরাতে হয় (পাতা আর এজেন্ট দুজনের জন্যই)।
- এজেন্ট শুধু Mahtab বললে প্রজেক্ট সরায়; কাজ শেষ হলে `touch` দিয়ে "শেষ কাজ" তারিখ লেখে।
