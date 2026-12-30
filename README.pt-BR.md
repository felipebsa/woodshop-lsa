# Marcenaria LSA

[English](README.md)

Site e sistema de produção para a LSA, marcenaria de móveis sob medida que também corta e cola fita em chapas para outras empresas. No site, o pedido de orçamento abre o WhatsApp com o texto pronto. No sistema, a gestão organiza pedidos, materiais, prazos e dinheiro, e a oficina vê no celular o que fazer agora.

O [sistema](sistema/README.pt-BR.md) é feito com FastAPI, PostgreSQL e React. O site é feito com Astro e Tailwind CSS, e a animação da chapa foi renderizada no Blender e é tocada quadro a quadro pela rolagem.

**Status:** o sistema completo funciona e roda com Docker. A demo online mostra as telas com dados inventados, e o orçamento pedido no site ainda não chega ao sistema.

**Demonstração:** [site](https://woodshop.felipebsa.com.br) e [sistema](https://felipebsa.com.br/demo/lsa/).

## Telas

Os clientes e valores do sistema são inventados.

![Abertura do site com a chapa de madeira](.github/assets/screenshots/site.jpg)

| Borda, na animação da rolagem | Entrega, na animação da rolagem |
|---|---|
| ![Borda, na animação da rolagem](.github/assets/screenshots/edge.png) | ![Entrega, na animação da rolagem](.github/assets/screenshots/delivery.png) |

| Sistema: entregas e valores a receber | Sistema: quadro de produção |
|---|---|
| ![Sistema: entregas e valores a receber](sistema/docs/inicio.webp) | ![Sistema: quadro de produção](sistema/docs/producao.webp) |

## Rodar no computador

Precisa do Node.js 22 ou mais novo.

```bash
npm install      # só na primeira vez
npm run dev      # abre em http://localhost:4330
npm run build    # gera o site em dist/
```

## Páginas

| Página | Conteúdo |
|--------|----------|
| `index` | Site: a chapa desce, passa por corte, borda e entrega e abre uma cozinha pronta, avaliações, serviços, fotos e pedido de orçamento |
| `sistema` | Demonstração antiga, que roda só no navegador: entregas, quadro de produção, calculadora de orçamento e materiais |

## Sobre o sistema

O sistema completo, com login e banco de dados, está na pasta [`sistema`](sistema/README.pt-BR.md). A demonstração do sistema, no link acima, usa as telas dele com clientes e valores inventados, e o que você mudar fica só no seu navegador. O orçamento pedido no site ainda não chega ao sistema completo.

As fotos são do Instagram da marcenaria.

## Publicar no Netlify

Add new site, depois Import an existing project, e escolha este repositório. O `netlify.toml` já diz como gerar o site.

## Publicar no Railway

New Project, depois Deploy from GitHub repo, e escolha este repositório. O Railway acha o `Dockerfile`. Depois clique em Generate Domain em Settings, Networking.
