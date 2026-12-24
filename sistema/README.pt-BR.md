# LSA: sistema de produção

[English](README.md)

Sistema para uma marcenaria sob medida que também corta e cola fita para outras empresas. O escritório organiza pedidos, material, prazos e valores no computador. A oficina abre o celular e vê o que fazer agora.

![Tela de pedidos, com edição na própria célula](docs/pedidos.webp)

- [O que ele resolve](#o-que-ele-resolve)
- [Por que são duas partes](#por-que-são-duas-partes)
- [Testar no computador](#testar-no-computador)
- [Cada parte da gestão](#cada-parte-da-gestão)
- [O que a oficina vê](#o-que-a-oficina-vê)
- [Como a fila decide](#como-a-fila-decide)
- [Um pedido do começo ao fim](#um-pedido-do-começo-ao-fim)
- [Como foi feito](#como-foi-feito)
- [Inspirações e referências](#inspirações-e-referências)

## O que ele resolve

Uma marcenaria tem três perguntas todos os dias: o que fazer primeiro, o que falta comprar e quando fica pronto. Numa planilha, alguém precisa refazer essas contas a cada mudança. Aqui elas se refazem sozinhas: quando chega uma chapa, muda um prazo ou alguém termina uma etapa, a fila, as compras e as previsões se ajustam.

## Por que são duas partes

É um sistema só, com os mesmos pedidos, visto por pessoas com trabalhos diferentes.

| | Gestão | Oficina |
|---|---|---|
| Quem usa | Quem organiza a marcenaria | Quem corta, cola fita, monta e entrega |
| Onde | Computador, e funciona no celular | Celular |
| Pergunta que responde | Como estão os pedidos, o dinheiro e os prazos? | O que eu faço agora? |
| Vê valores | Sim | Não |
| Vê os recados | Escreve e acompanha quem leu | Lê dentro do serviço e toca em Entendi |

Se fosse uma tela só, quem está na serra teria que procurar o próprio serviço no meio de valores e relatórios, e os preços ficariam à vista de todos. Cada pessoa entra com o próprio usuário e cai direto na sua parte. A gestão pode abrir **Ver como a oficina** para conferir o que aparece lá.

## Testar no computador

Precisa do Docker.

```bash
cd sistema
docker compose up --build
```

- Sistema: http://localhost:4340
- Site: http://localhost:4330

Ele abre com dados inventados. Na tela de entrada há um botão para cada lado, ou use `gestao` e `oficina`, com a senha `marcenaria123`.

Para atualizar uma cópia que já existe, rode `git pull` e o mesmo comando de novo. O banco se atualiza ao iniciar. Para trocar os dados antigos pelos exemplos novos: Configurações, Você, Voltar ao começo.

## Cada parte da gestão

### Início

![Início com o que precisa de atenção](docs/inicio.webp)

Mostra primeiro o que precisa de atenção: atrasos, prazos apertados, avisos da oficina e compras do dia. Clicar em um item abre o próprio pedido ou material, e um pedido que já está nessa lista não se repete na parte Na bancada agora.

Em **Personalizar** dá para escolher os números do topo e quais blocos aparecem, em que ordem. Há 8 números e 9 blocos, entre eles próximas entregas, compras, orçamentos sem resposta e entregues e não pagos.

### Pedidos

Uma planilha em que cada linha é um pedido.

- **Editar na célula.** Situação, entrega, valor, nome e colunas próprias mudam ali mesmo, sem abrir o pedido.
- **Barras finas.** Uma mostra quanto já foi pago, a outra quantas etapas estão prontas.
- **Colunas próprias.** Texto, número, dinheiro, data, lista de opções ou caixa de marcar. Cada uma pode aparecer ou não para a oficina.
- **Arrumar do seu jeito.** Arraste o título para mudar a ordem, esconda o que não usa e ordene por qualquer coluna que aceite.
- **Somas no rodapé.** Quantidade, valor total e total pago do que está na lista.
- **Vários de uma vez.** Marque as linhas, ou toque em Selecionar vários, para arquivar ou excluir tudo junto. As mesmas marcas funcionam em Clientes e Materiais.

| Tecla | O que faz |
|-------|-----------|
| Setas, Tab | Anda entre as células |
| Digitar | Substitui o conteúdo da célula |
| Enter ou F2 | Edita a célula; no nome do pedido, Enter abre a ficha |
| Esc | Desiste da mudança |
| Delete | Limpa a data ou a coluna própria |
| Espaço | Marca a linha, ou a caixa de uma coluna de marcar |
| Ctrl+C e Ctrl+V | Copia e cola, também a partir do Excel |
| Ctrl+Z | Desfaz a última mudança |

No celular, a planilha vira uma lista de cartões.

A ficha do pedido tem quatro partes: Resumo, Dinheiro, Fotos e Detalhes. Dela saem as mensagens prontas para o WhatsApp e um link para o cliente acompanhar o andamento, sem valores.

### Produção

![Quadro de produção por etapa](docs/producao.webp)

Um quadro com uma coluna por etapa. Arraste um pedido para mudar de etapa. **Nova coluna** cria uma etapa, como pintura, e o menu de cada coluna renomeia, muda de lugar ou remove.

### Calendário

![Calendário de entregas](docs/calendario.webp)

As entregas do mês. No computador, arraste um pedido para outro dia para mudar a data. O amarelo avisa que o prazo está apertado e o vermelho, que já passou.

### Recados

O que o escritório quer dizer à oficina, sem precisar ir até lá. Um recado pode ser de um pedido, de um cliente (aparece em todos os pedidos dele) ou de todos. Ele aparece dentro do serviço, no celular, e a gestão vê quem já leu. Na mesma tela chegam os avisos da oficina, como material acabando ou peça com defeito.

### Cadastros e contas

- **Clientes:** clientes finais e empresas que terceirizam corte ou fita, com pedidos, total e o que falta receber.
- **Materiais:** estoque, o que já está separado para pedidos, o que está a caminho e as sobras de chapa.
- **Compras:** o que falta para cada pedido e até que dia comprar para não atrasar.
- **Relatórios:** vendas, recebimentos, pontualidade e em que etapa os pedidos mais esperam, com exportação para o Excel.

### Lixeira, arquivo e configurações

Excluir manda para a lixeira e tira das contas. Arquivar tira das listas e mantém o histórico. Os dois podem voltar, e só a lixeira apaga de vez.

Em Configurações ficam a equipe, as etapas e as horas por dia de cada uma, os dias de trabalho, os preços e o texto das mensagens. O modo claro ou escuro vale para cada aparelho.

## O que a oficina vê

<img src="docs/oficina.webp" alt="Tela da oficina no celular" width="300">

1. **Com você agora:** o serviço que a pessoa começou, com os recados e um botão grande para terminar.
2. **O que fazer agora:** os próximos da fila, na ordem certa e só com material completo.
3. **Materiais e sobras:** consulta de estoque e registro de um pedaço que sobrou.
4. **Avisar:** acabou material, peça com defeito, dúvida. Chega na hora para a gestão.

## Como a fila decide

1. Quem já começou continua.
2. Depois vem quem tem o material completo, do prazo mais curto para o mais longo.
3. Pedido que espera material só entra quando chegar tudo, para ser feito de uma vez. Ele não prende chapa que outro pedido completo poderia usar. O que falta vira compra, com a data limite.
4. A gestão pode passar um pedido na frente.

A previsão soma as horas de cada etapa, na ordem da fila, com quanto a oficina dá conta por dia, e pula os dias em que ela não abre.

As regras ficam em `backend/app/core/planner.py`, sem acesso ao banco, para poderem ser testadas sozinhas. O valor da hora, a margem, a perda de material, a tabela de serviços e as horas por dia vêm com **números de exemplo** e devem ser trocados pelos reais.

## Um pedido do começo ao fim

1. A gestão cria o pedido com cliente, material e horas. O sistema sugere o preço e a primeira data possível.
2. O orçamento vai para o cliente pelo WhatsApp.
3. Aprovado, o pedido entra na fila. Se falta material, aparece em Compras.
4. A oficina toca em Começar e em Terminei a cada etapa, e o quadro anda sozinho.
5. O cliente acompanha pelo link.
6. Na entrega, o pedido sai da fila e o que falta receber continua à vista.

## Como foi feito

| Parte | Tecnologia |
|-------|------------|
| API | Python 3.13, FastAPI, SQLAlchemy, Pydantic |
| Banco | PostgreSQL 16, migrações com Alembic |
| Telas | React 19, TypeScript, Vite, Tailwind CSS |
| Planilha, quadro e calendário | Feitos no próprio projeto, sem biblioteca de tabela |
| Excel | openpyxl |
| Testes | pytest, com PostgreSQL de verdade |

```text
sistema/
  backend/app/
    core/       regras: fila, estoque, lixeira, colunas próprias
    models/     tabelas do banco
    routes/     endereços da API
    schemas/    o que a API aceita
    demo.py     dados inventados
  backend/alembic/   migrações
  backend/tests/     testes
  frontend/src/
    screens/    uma tela por arquivo
    components/ planilha, fichas, recados e peças comuns
    lib/        API, formatos e preferências
```

O mesmo endereço serve a API e as telas, então publicar é subir um contêiner e um banco.

### Desenvolver

Python 3.13, Node.js 22 e o banco do compose (`docker compose up banco`).

```bash
# API, dentro de backend (copie o .env.example e preencha as variáveis)
pip install -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --port 4340 --reload

# telas, dentro de frontend: abre em http://localhost:4341
npm install
npm run dev

# testes, dentro de backend (crie antes o banco lsa_test)
pytest
```

### Publicar no Railway

Crie um serviço deste repositório com o diretório raiz `/sistema`, mais um PostgreSQL. Variáveis do serviço:

| Variável | Valor |
|----------|-------|
| `DATABASE_URL` | a do PostgreSQL |
| `SECRET_KEY` | `python -c "import secrets; print(secrets.token_hex(32))"` |
| `ADMIN_LOGIN`, `ADMIN_PASSWORD` | primeiro acesso da gestão |
| `SITE_URL` | endereço do site, para onde a logo leva |
| `DEMO` | `true` só para demonstração; não use com dados reais |

No serviço do site, `PUBLIC_SISTEMA_URL` com o endereço do sistema faz o site apontar para ele no lugar da demonstração antiga.

## Inspirações e referências

O visual e o modo de usar partem de produtos que já resolvem bem cada parte. Nenhuma tela foi copiada: de cada um ficou uma ideia.

| De onde | O que ficou aqui |
|---------|------------------|
| **Linear**: [como refizeram a interface](https://linear.app/now/how-we-redesigned-the-linear-ui), [a atualização mais recente](https://linear.app/now/behind-the-latest-design-refresh) e [as mudanças](https://linear.app/changelog/2026-03-12-ui-refresh) | O conteúdo chama mais atenção que o menu. Fundo neutro, poucas bordas, cor só para avisar algo |
| **Attio**: [tabelas](https://attio.com/help/reference/managing-your-data/views/create-and-manage-table-views.md), [atributos](https://attio.com/help/reference/managing-your-data/attributes/create-manage-attributes) e [copiar e colar](https://attio.com/changelog/multi-cell-copy-and-paste) | Editar na célula, criar coluna pelo +, esconder e reordenar, somas no rodapé |
| **Airtable**: [atalhos](https://support.airtable.com/docs/airtable-keyboard-shortcuts), [copiar e colar](https://support.airtable.com/docs/an-overview-of-airtable-s-copy-and-paste-functions) e [interfaces](https://support.airtable.com/docs/interface-designer-overview) | Teclado igual ao de uma planilha, colar do Excel, telas diferentes sobre os mesmos dados |
| **Notion**: [propriedades](https://notion.com/help/database-properties) | Tipos simples de coluna: texto, número, data, opções e marcar |
| **monday.com**: [coluna de progresso](https://support.monday.com/hc/en-us/articles/360001150365-The-Progress-Tracking-Column) | As etapas resumidas em uma barra na linha |
| **Katana**: [app do chão de fábrica](https://support.katanamrp.com/en/articles/5967437-shop-floor-control-app-overview) e [guia do operador](https://support.katanamrp.com/en/articles/12586926-shop-floor-operator-quick-start-guide) | Quem produz tem a própria tela, com tarefas, recados e os botões de começar e terminar |
| **CorteCloud**: [integração com sistemas](https://cortecloud.com/api-docs/en/comecando/erp) | A linguagem do setor: chapa, fita, serviço. A ligação entre os dois ainda não existe |

Leituras sobre tabelas:

- Nielsen Norman Group, [Data Tables](https://nngroup.com/articles/data-tables)
- UX Planet, [Best Practices for Inline Editing in Tables](https://uxplanet.org/best-practices-for-inline-editing-in-tables-993caf06c171): mudança rápida na célula, dado importante em janela própria. Por isso um pagamento abre um formulário
- UX Movement, [The Best Bulk Edit UI for Data Tables](https://uxmovement.substack.com/p/the-best-bulk-edit-ui-for-data-tables)

## Ainda não faz

- Importar uma planilha inteira do Excel de uma vez. Hoje dá para colar nas células de pedidos que já existem.
- Trocar dados com o CorteCloud.
- Receber direto o pedido de orçamento feito no site.

Todos os clientes, pedidos e valores da demonstração são inventados.
