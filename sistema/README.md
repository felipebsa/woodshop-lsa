# LSA: production system

[Português](README.pt-BR.md)

A system for a custom furniture shop that also cuts and edges boards for other companies. The office organizes orders, materials, deadlines and money on a computer. The workshop opens a phone and sees what to do now.

![Orders screen, edited right in the cell](docs/pedidos.webp)

- [What it solves](#what-it-solves)
- [Why there are two sides](#why-there-are-two-sides)
- [Try it on your computer](#try-it-on-your-computer)
- [Each part of the office side](#each-part-of-the-office-side)
- [What the workshop sees](#what-the-workshop-sees)
- [How the queue decides](#how-the-queue-decides)
- [An order from start to finish](#an-order-from-start-to-finish)
- [How it is built](#how-it-is-built)
- [Inspiration and references](#inspiration-and-references)

The interface is in Brazilian Portuguese. Screen names below come with the original label.

## What it solves

A furniture shop faces three questions every day: what to do first, what to buy and when it will be ready. In a spreadsheet, someone has to redo that math after every change. Here it redoes itself: when a board arrives, a deadline moves or someone finishes a stage, the queue, the purchases and the forecasts adjust.

## Why there are two sides

It is one system with the same orders, seen by people who do different work.

| | Office (Gestão) | Workshop (Oficina) |
|---|---|---|
| Who uses it | Whoever runs the shop | Whoever cuts, edges, assembles and delivers |
| Where | Computer, and it works on a phone | Phone |
| Question it answers | How are the orders, the money and the deadlines? | What do I do now? |
| Sees prices | Yes | No |
| Notes | Writes them and sees who read them | Reads them inside the job and taps Entendi (got it) |

With a single screen, the person at the saw would have to find their job among prices and reports, and everyone would see the prices. Each person signs in with their own account and lands on their side. The office can open **Ver como a oficina** (see as the workshop) to check what shows up there.

## Try it on your computer

You need Docker.

```bash
cd sistema
docker compose up --build
```

- System: http://localhost:4340
- Website: http://localhost:4330

It starts with made-up data. The sign-in screen has one button per side, or use `gestao` (office) and `oficina` (workshop) with the password `marcenaria123`.

To update an existing copy, run `git pull` and the same command again. The database updates on start. To replace old data with the new examples: Configurações, Você, Voltar ao começo.

## Each part of the office side

### Home (Início)

![Home screen with what needs attention](docs/inicio.webp)

Shows what needs attention first: late orders, tight deadlines, workshop alerts and purchases due today. Clicking an item opens that order or material, and an order already on that list is not repeated under what is on the bench now.

**Personalizar** chooses the numbers at the top and which blocks appear, in which order. There are 8 numbers and 9 blocks, including upcoming deliveries, purchases, unanswered quotes and delivered but unpaid orders.

### Orders (Pedidos)

A spreadsheet where each row is an order.

- **Edit in the cell.** Status, delivery date, price, name and custom columns change right there, without opening the order.
- **Thin bars.** One shows how much has been paid, the other how many stages are done.
- **Custom columns.** Text, number, money, date, list of options or checkbox. Each one can be shown to the workshop or not.
- **Your own layout.** Drag a header to reorder, hide what you don't use and sort by any column that allows it.
- **Totals in the footer.** Count, total price and total paid for what is on the list.
- **Many at once.** Check the rows, or tap Selecionar vários, to archive or delete them together. Customers and Materials work the same way.

| Key | What it does |
|-----|--------------|
| Arrows, Tab | Move between cells |
| Typing | Replaces the cell's content |
| Enter or F2 | Edits the cell; on the order name, Enter opens the order |
| Esc | Cancels the change |
| Delete | Clears the date or the custom column |
| Space | Selects the row, or toggles a checkbox column |
| Ctrl+C and Ctrl+V | Copy and paste, also from Excel |
| Ctrl+Z | Undoes the last change |

On a phone, the spreadsheet becomes a list of cards.

An open order has four parts: summary, money, photos and details. It also holds ready-made WhatsApp messages and a link for the customer to follow progress, without prices.

### Production (Produção)

![Production board by stage](docs/producao.webp)

A board with one column per stage. Drag an order to change its stage. **Nova coluna** creates a stage, such as painting, and each column's menu renames, moves or removes it.

### Calendar (Calendário)

![Delivery calendar](docs/calendario.webp)

The month's deliveries. On a computer, drag an order to another day to change its date. Yellow means the deadline is tight, red means it has passed.

### Notes (Recados)

What the office wants to tell the workshop without walking over. A note can be about one order, one customer (it shows on all their orders) or everyone. It appears inside the job, on the phone, and the office sees who read it. Alerts from the workshop arrive on the same screen, such as material running out or a faulty part.

### Records and accounts (Cadastros e contas)

- **Customers:** homeowners and companies that outsource cutting or edging, with orders, totals and what is still owed.
- **Materials:** stock, what is set aside for orders, what is on its way and board leftovers.
- **Purchases:** what each order is missing and the last day to buy it without delay.
- **Reports:** sales, payments, punctuality and the stage where orders wait longest, with an Excel export.

### Trash, archive and settings

Deleting sends a record to the trash and out of the totals. Archiving takes it off the lists and keeps the history. Both can be restored, and only the trash deletes for good.

Settings hold the team, the stages and hours per day of each one, the working days, the prices and the message texts. Light or dark mode is chosen per device.

## What the workshop sees

<img src="docs/oficina.webp" alt="Workshop screen on a phone" width="300">

1. **With you now:** the job the person started, with its notes and a large button to finish.
2. **What to do now:** next in the queue, in the right order and only with all the material.
3. **Materials and leftovers:** check the stock and record a leftover piece.
4. **Alert:** out of material, faulty part, a question. The office gets it right away.

## How the queue decides

1. Orders already started keep going.
2. Then come orders with all their material, closest deadline first.
3. An order waiting for material only joins when everything has arrived, so it is done in one go. It does not hold boards that another complete order could use. What is missing becomes a purchase, with a buy-by date.
4. The office can push an order to the front.

The forecast adds the hours of each stage, in queue order, against what the shop can do per day, and skips the days it is closed.

The rules live in `backend/app/core/planner.py`, with no database access, so they can be tested alone. Hourly rate, margin, material waste, service prices and hours per day come with **example numbers** and should be replaced with real ones.

## An order from start to finish

1. The office creates the order with customer, material and hours. The system suggests the price and the earliest possible date.
2. The quote goes to the customer on WhatsApp.
3. Once approved, the order joins the queue. If material is missing, it shows up under Purchases.
4. The workshop taps start and finish at each stage, and the board moves by itself.
5. The customer follows along through the link.
6. On delivery, the order leaves the queue and what is still owed stays in view.

## How it is built

| Part | Technology |
|------|------------|
| API | Python 3.13, FastAPI, SQLAlchemy, Pydantic |
| Database | PostgreSQL 16, Alembic migrations |
| Screens | React 19, TypeScript, Vite, Tailwind CSS |
| Spreadsheet, board and calendar | Written in this project, no table library |
| Excel | openpyxl |
| Tests | pytest against a real PostgreSQL |

```text
sistema/
  backend/app/
    core/       rules: queue, stock, trash, custom columns
    models/     database tables
    routes/     API endpoints
    schemas/    what the API accepts
    demo.py     made-up data
  backend/alembic/   migrations
  backend/tests/     tests
  frontend/src/
    screens/    one screen per file
    components/ spreadsheet, record sheets, notes and shared parts
    lib/        API, formatting and preferences
```

One address serves both the API and the screens, so publishing takes one container and one database.

### Development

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

### Publishing on Railway

Create a service from this repository with root directory `/sistema`, plus a PostgreSQL. Service variables:

| Variable | Value |
|----------|-------|
| `DATABASE_URL` | from PostgreSQL |
| `SECRET_KEY` | `python -c "import secrets; print(secrets.token_hex(32))"` |
| `ADMIN_LOGIN`, `ADMIN_PASSWORD` | first office account |
| `SITE_URL` | website address, where the logo leads |
| `DEMO` | `true` for demonstrations only; leave it out with real data |

On the website service, setting `PUBLIC_SISTEMA_URL` to the system's address replaces the old demo with it.

## Inspiration and references

The look and the way it works start from products that already solve each part well. No screen was copied: one idea stayed from each.

| Source | What stayed here |
|---------|------------------|
| **Linear**: [how they redesigned the interface](https://linear.app/now/how-we-redesigned-the-linear-ui), [the latest refresh](https://linear.app/now/behind-the-latest-design-refresh) and [the changelog](https://linear.app/changelog/2026-03-12-ui-refresh) | Content stands out more than the menu. Neutral background, few borders, color only when it says something |
| **Attio**: [tables](https://attio.com/help/reference/managing-your-data/views/create-and-manage-table-views.md), [attributes](https://attio.com/help/reference/managing-your-data/attributes/create-manage-attributes) and [copy and paste](https://attio.com/changelog/multi-cell-copy-and-paste) | Editing in the cell, adding a column with +, hiding and reordering, totals in the footer |
| **Airtable**: [shortcuts](https://support.airtable.com/docs/airtable-keyboard-shortcuts), [copy and paste](https://support.airtable.com/docs/an-overview-of-airtable-s-copy-and-paste-functions) and [interfaces](https://support.airtable.com/docs/interface-designer-overview) | Spreadsheet keyboard, pasting from Excel, different screens over the same data |
| **Notion**: [properties](https://notion.com/help/database-properties) | Simple column types: text, number, date, options and checkbox |
| **monday.com**: [progress column](https://support.monday.com/hc/en-us/articles/360001150365-The-Progress-Tracking-Column) | Stages summed up in one bar on the row |
| **Katana**: [shop floor app](https://support.katanamrp.com/en/articles/5967437-shop-floor-control-app-overview) and [operator guide](https://support.katanamrp.com/en/articles/12586926-shop-floor-operator-quick-start-guide) | Whoever builds has their own screen, with tasks, notes and start and finish buttons |
| **CorteCloud**: [ERP integration](https://cortecloud.com/api-docs/en/comecando/erp) | The vocabulary of the trade: board, edge band, service. The two are not connected yet |

Reading on tables:

- Nielsen Norman Group, [Data Tables](https://nngroup.com/articles/data-tables)
- UX Planet, [Best Practices for Inline Editing in Tables](https://uxplanet.org/best-practices-for-inline-editing-in-tables-993caf06c171): quick changes in the cell, important data in its own window. That is why a payment opens a form
- UX Movement, [The Best Bulk Edit UI for Data Tables](https://uxmovement.substack.com/p/the-best-bulk-edit-ui-for-data-tables)

## Not there yet

- Importing a whole Excel sheet at once. Today you can paste into the cells of existing orders.
- Exchanging data with CorteCloud.
- Receiving quote requests from the website directly.

All customers, orders and prices in the demo are made up.
