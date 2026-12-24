# LSA: sistema de produção

[English](README.md)

Sistema para uma marcenaria sob medida que também corta e cola fita para outras empresas. A gestão organiza pedidos, material e entregas no computador; a oficina vê no celular o que fazer agora.

FastAPI, PostgreSQL, React e Tailwind CSS.

## Testar no computador

Precisa do Docker.

```bash
cd sistema
docker compose up --build
```

- Sistema: http://localhost:4340
- Site: http://localhost:4330

Ele abre com dados inventados. Na tela de entrada há um botão para cada acesso, ou use `gestao` e `oficina`, com a senha `marcenaria123`. Para voltar os dados ao começo: Configurações, Dados de exemplo.

## Como a fila funciona

1. Quem já começou continua.
2. Depois, quem tem o material completo, do prazo mais curto para o mais longo.
3. Pedido que espera material só entra quando chegar tudo, e o que falta vira aviso de compra com a data limite.
4. A gestão pode passar um pedido na frente.

A previsão de entrega usa as horas de cada pedido e quanto a oficina dá conta por dia em cada etapa. As regras ficam em `backend/app/core/planner.py`; etapas, dias de trabalho, preços e mensagens mudam na tela de Configurações.

## Desenvolver

Python 3.13, Node.js 22 e o banco do compose (`docker compose up banco`).

```bash
# API, na pasta backend (copie .env.example e preencha as variáveis)
pip install -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --port 4340 --reload

# telas, na pasta frontend: abre em http://localhost:4341
npm install
npm run dev

# testes, na pasta backend (crie antes o banco lsa_test)
pytest
```

## Publicar no Railway

Crie um serviço com este repositório e a pasta raiz `/sistema`, e um PostgreSQL. Variáveis do serviço:

| Variável | Valor |
|----------|-------|
| `DATABASE_URL` | a do PostgreSQL |
| `SECRET_KEY` | `python -c "import secrets; print(secrets.token_hex(32))"` |
| `ADMIN_LOGIN`, `ADMIN_PASSWORD` | a primeira conta de gestão |
| `SITE_URL` | endereço do site, para onde a logo leva |
| `DEMO` | `true` só para demonstração; deixe de fora com dados reais |

No serviço do site, `PUBLIC_SISTEMA_URL` com o endereço do sistema troca a demonstração antiga por ele.
