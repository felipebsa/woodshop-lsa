# Woodshop LSA

[Português](README.pt-BR.md)

Website and management system demo for LSA, a custom furniture shop. A quote requested on the site opens WhatsApp with the message ready, and also shows up in the system.

Built with Astro and Tailwind CSS. The board animation was rendered in Blender and plays frame by frame as you scroll.

**Demo:** [website](https://felipebsa.com.br/clientes/lsa/) and [system](https://felipebsa.com.br/clientes/lsa-sistema/), in the copy that lives in [felipebsa-site](https://github.com/felipebsa/felipebsa-site). It may be behind this code.

## Screenshots

The interface is in Portuguese, and the customers and values in the system are made up.

![Website opening with the wooden board](.github/assets/screenshots/site.jpg)

| Edge banding, in the scroll animation | Delivery, in the scroll animation |
|---|---|
| ![Edge banding, in the scroll animation](.github/assets/screenshots/edge.png) | ![Delivery, in the scroll animation](.github/assets/screenshots/delivery.png) |

| System: deliveries and payments | System: production board |
|---|---|
| ![System: deliveries and payments](.github/assets/screenshots/today.png) | ![System: production board](.github/assets/screenshots/production.png) |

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
| `sistema` | Deliveries, production board, quote calculator and materials |

## About the system

It is a demo. Customers and values are made up, everything is stored in the browser and there is no login. Real use needs a backend, a database and passwords.

The photos come from the shop's Instagram.

## Publishing on Netlify

Add new site, then Import an existing project, and pick this repository. `netlify.toml` already says how to build it.

## Publishing on Railway

New Project, then Deploy from GitHub repo, and pick this repository. Railway finds the `Dockerfile`. Then click Generate Domain under Settings, Networking.
