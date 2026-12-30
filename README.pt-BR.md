# Marcenaria LSA

[English](README.md)

Site e demonstração de sistema de gestão para a LSA, marcenaria de móveis sob medida. O orçamento pedido no site abre o WhatsApp com o texto pronto e também aparece no sistema.

Feito com Astro e Tailwind CSS. A animação da chapa foi renderizada no Blender e é tocada quadro a quadro pela rolagem.

**Demonstração:** [site](https://woodshop.felipebsa.com.br) e [sistema](https://felipebsa.com.br/demo/lsa/).

## Telas

Os clientes e valores do sistema são inventados.

![Abertura do site com a chapa de madeira](.github/assets/screenshots/site.jpg)

| Borda, na animação da rolagem | Entrega, na animação da rolagem |
|---|---|
| ![Borda, na animação da rolagem](.github/assets/screenshots/edge.png) | ![Entrega, na animação da rolagem](.github/assets/screenshots/delivery.png) |

| Sistema: entregas e valores a receber | Sistema: quadro de produção |
|---|---|
| ![Sistema: entregas e valores a receber](.github/assets/screenshots/today.png) | ![Sistema: quadro de produção](.github/assets/screenshots/production.png) |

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
| `sistema` | Entregas, quadro de produção, calculadora de orçamento e materiais |

## Sobre o sistema

O sistema completo, com login e banco de dados, está na pasta [`sistema`](sistema/README.pt-BR.md). A demonstração do sistema, no link acima, usa as telas dele com clientes e valores inventados, e o que você mudar fica só no seu navegador.

As fotos são do Instagram da marcenaria.

## Publicar no Netlify

Add new site, depois Import an existing project, e escolha este repositório. O `netlify.toml` já diz como gerar o site.

## Publicar no Railway

New Project, depois Deploy from GitHub repo, e escolha este repositório. O Railway acha o `Dockerfile`. Depois clique em Generate Domain em Settings, Networking.
