# Woodshop LSA

[Português](README.pt-BR.md)

Website and production system for LSA, a custom furniture shop that also cuts and edges boards for other companies. On the website, a quote request opens WhatsApp with the message ready. In the system, the office organizes orders, materials, deadlines and money, and the workshop sees on a phone what to do now.

The [system](sistema/README.md) is built with FastAPI, PostgreSQL and React. The website is built with Astro and Tailwind CSS, and its board animation was rendered in Blender and plays frame by frame as you scroll.

**Status:** the full system works and runs with Docker. The online demo shows its screens with made-up data, and quote requests from the website do not reach the system yet.

**Demo:** [website](https://woodshop.felipebsa.com.br) and [system](https://felipebsa.com.br/demo/lsa/).

## Screenshots

The interface is in Portuguese, and the customers and values in the system are made up.

![Website opening with the wooden board](.github/assets/screenshots/site.jpg)

| Edge banding, in the scroll animation | Delivery, in the scroll animation |
|---|---|
| ![Edge banding, in the scroll animation](.github/assets/screenshots/edge.png) | ![Delivery, in the scroll animation](.github/assets/screenshots/delivery.png) |

| System: deliveries and payments | System: production board |
|---|---|
| ![System: deliveries and payments](sistema/docs/inicio.webp) | ![System: production board](sistema/docs/producao.webp) |

## Run it on your computer

You need Node.js 22 or newer.

```bash
npm install      # first time only
npm run dev      # opens http://localhost:4330
npm run build    # builds the site into dist/
```

## Pages

| Page | Content |
|------|---------|
| `index` | Website: a board goes through cutting, edging and delivery and opens a finished kitchen, reviews, services, photos and quote form |
| `sistema` | Older demo that runs only in the browser: deliveries, production board, quote calculator and materials |

## About the system

The full system, with login and database, is in [`sistema`](sistema/README.md). The system demo linked above runs its screens with made-up customers and values, and what you change stays in your browser. Quote requests from the website do not reach the full system yet.

The photos come from the shop's Instagram.

## Publishing on Netlify

Add new site, then Import an existing project, and pick this repository. `netlify.toml` already says how to build it.

## Publishing on Railway

New Project, then Deploy from GitHub repo, and pick this repository. Railway finds the `Dockerfile`. Then click Generate Domain under Settings, Networking.
