# LSA: production system

[Português](README.pt-BR.md)

A system for a custom furniture shop that also cuts and edges boards for other companies. The office plans orders, materials and deliveries on a computer; the workshop sees on a phone what to do next.

FastAPI, PostgreSQL, React and Tailwind CSS.

## Try it on your computer

You need Docker.

```bash
cd sistema
docker compose up --build
```

- System: http://localhost:4340
- Website: http://localhost:4330

It starts with made-up data. The sign-in screen has one button per role, or use `gestao` (office) and `oficina` (workshop) with the password `marcenaria123`.

## How the queue works

1. Orders already started keep going.
2. Then come orders with all their material, closest deadline first.
3. An order waiting for material only joins when everything has arrived. What is missing becomes a purchase alert with a buy-by date.
4. The office can push an order to the front.

The delivery forecast uses the hours of each order and the daily capacity of each stage. The rules live in `backend/app/core/planner.py`; stages, working days, prices and messages are edited in the Settings screen.

## Development

Python 3.13, Node.js 22 and the compose database (`docker compose up banco`).

```bash
# API, inside backend (copy .env.example and set the variables)
pip install -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --port 4340 --reload

# screens, inside frontend: opens at http://localhost:4341
npm install
npm run dev

# tests, inside backend (create the lsa_test database first)
pytest
```

## Publishing on Railway

Create a service from this repository with root directory `/sistema`, plus a PostgreSQL. Service variables:

| Variable | Value |
|----------|-------|
| `DATABASE_URL` | from PostgreSQL |
| `SECRET_KEY` | `python -c "import secrets; print(secrets.token_hex(32))"` |
| `ADMIN_LOGIN`, `ADMIN_PASSWORD` | first office account |
| `SITE_URL` | website address, where the logo leads |
| `DEMO` | `true` for demonstrations only; leave it out with real data |

On the website service, setting `PUBLIC_SISTEMA_URL` to the system's address replaces the old demo with it.
