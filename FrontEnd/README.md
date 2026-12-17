# Mentary · Front-end

Interface web do **Mentary**: envia provas (PDF ou foto), extrai as questões com IA, deixa o professor **revisar e homologar** cada uma e mantém um **Banco de Questões** pronto para uso.

O front conversa com a API `mentary-ia-extractor` (Express + Supabase + Gemini) e usa o **Supabase Auth** para o login.

## Sumário

- [O que o sistema faz](#o-que-o-sistema-faz)
- [Tecnologias](#tecnologias)
- [Como rodar](#como-rodar)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Scripts](#scripts)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Telas e rotas](#telas-e-rotas)
- [Fluxo principal](#fluxo-principal)
- [Integração com a API](#integração-com-a-api)
- [Estilos, tema e celular](#estilos-tema-e-celular)
- [Publicar (build)](#publicar-build)
- [Problemas comuns](#problemas-comuns)
- [Limitações conhecidas e próximos passos](#limitações-conhecidas-e-próximos-passos)
- [Convenções para quem for mexer](#convenções-para-quem-for-mexer)

## O que o sistema faz

| Área | O que o usuário consegue fazer |
|---|---|
| **Login** | Entrar com e-mail e senha (Supabase Auth). A sessão é guardada e renovada sozinha; todas as telas, menos o login, exigem estar autenticado. |
| **Extrator** | Enviar PDF, PNG ou JPG (até 25 MB) por seleção, arrastando o arquivo ou **tirando foto** (câmera do celular ou webcam). Acompanha o processamento da IA e abre a revisão quando termina. |
| **Revisão** | Conferir cada questão ao lado do documento original: editar enunciado, texto de apoio, alternativas, gabarito, explicação e metadados; **salvar**, **aprovar**, **rejeitar** (com motivo) ou deixar para **revisar depois**. Ao final, mostra um resumo. |
| **Revisar depois** | Ver as questões pendentes **agrupadas por documento** (uma "pasta" por prova, com data de envio), revisar uma questão ou todas as de um documento. |
| **Banco de Questões** | Ver as questões já homologadas, filtrar por disciplina, ano e dificuldade, buscar no enunciado, abrir a questão completa num popup e revisar as homologadas. |

## Tecnologias

- [React 19](https://react.dev) + [Vite](https://vite.dev)
- [React Router](https://reactrouter.com) (rotas e rotas protegidas)
- [Supabase JS](https://supabase.com/docs/reference/javascript) (somente autenticação)
- [lucide-react](https://lucide.dev) (ícones)
- [oxlint](https://oxc.rs/docs/guide/usage/linter) (lint)
- CSS puro, com variáveis para tema claro/escuro (sem framework de UI)

## Como rodar

**Pré-requisitos:** Node.js e npm atuais, e a API do Mentary rodando (veja o README do back-end, pasta `mentary-ia-extractor`).

```bash
# 1. dependências
npm install

# 2. variáveis de ambiente (veja a próxima seção)
cp .env.example .env      # no Windows (PowerShell): Copy-Item .env.example .env

# 3. servidor de desenvolvimento
npm run dev               # abre em http://localhost:5173
```

A API, por padrão, roda em `http://localhost:3000` (`npm run api` na pasta do back-end) e só aceita requisições das origens listadas em `CORS_ORIGINS`. Para desenvolvimento, `http://localhost:5173` e `http://127.0.0.1:5173` já estão liberadas.

### Testando no celular

```bash
npm run dev -- --host     # mostra o endereço da rede, ex.: http://192.168.0.10:5173
```

Abra esse endereço no celular (na mesma rede Wi-Fi). Ajustes necessários:

- Inclua esse endereço em `CORS_ORIGINS` no `.env` do **back-end** e reinicie a API.
- Em `VITE_API_URL`, use o IP do computador (`http://192.168.0.10:3000`) em vez de `localhost`, porque no celular `localhost` é o próprio aparelho.
- O botão **Tirar foto** abre o app da câmera do celular e funciona mesmo sem HTTPS. Já a **webcam do computador** só abre em `localhost` ou em HTTPS (regra do navegador).

## Variáveis de ambiente

Crie um arquivo `.env` na raiz do projeto (ao lado do `package.json`):

```env
# URL da API Express (sem barra no final)
VITE_API_URL=http://localhost:3000

# Projeto Supabase: o MESMO que a API usa para validar os tokens
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-publica-anon
```

| Variável | Onde encontrar |
|---|---|
| `VITE_API_URL` | Endereço onde a API está rodando. |
| `VITE_SUPABASE_URL` | Supabase → *Project Settings → API → Project URL*. Só o endereço base: **sem** `/auth/v1` e sem `/` no final. |
| `VITE_SUPABASE_ANON_KEY` | Supabase → *Project Settings → API → anon public*. É a mesma `SUPABASE_ANON_KEY` do `.env` da API. |

> **Segurança:** tudo que começa com `VITE_` vai para o navegador e fica visível para qualquer pessoa. Use **somente** a chave pública (`anon`). Nunca coloque aqui a `service_role`, a senha/URL do banco ou a chave do Gemini. Confirme que o `.env` está no `.gitignore`.

O Vite só lê o `.env` ao iniciar: depois de alterá-lo, pare e rode `npm run dev` de novo.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento com recarga automática. |
| `npm run build` | Gera a versão de produção na pasta `dist/`. |
| `npm run preview` | Serve o build localmente para conferir antes de publicar. |
| `npm run lint` | Roda o oxlint (regras de hooks e de componentes React). |

Ainda não há testes automatizados configurados.

## Estrutura do projeto

```text
src/
├── main.jsx                 entrada: provedores (auth, extração) e rotas
├── index.css                variáveis de cor (tema claro/escuro), layout, botões, sidebar
├── mobile.css               ajustes de celular (precisa ser o ÚLTIMO import do main.jsx)
├── assets/                  imagens
├── components/              peças reutilizáveis
│   ├── PrivateRoute.jsx       bloqueia rotas para quem não está logado
│   ├── sidebar.jsx            menu lateral
│   ├── dropzone.jsx           envio de arquivo, arrastar e soltar e "Tirar foto"
│   ├── photocapture.jsx       conferência da foto e janela da webcam
│   ├── filecard.jsx           cartão do arquivo enviado (progresso e status)
│   ├── docviewer.jsx          visualizador do documento original (PDF/imagem)
│   ├── questionmodal.jsx      popup com a questão completa (Banco)
│   ├── rejectmodal.jsx        pede o motivo ao rejeitar
│   ├── select.jsx             campo de seleção
│   └── themetoggle.jsx        botão de tema claro/escuro
├── contexts/
│   ├── AuthContext.jsx        sessão do Supabase (login, logout, token)
│   └── ExtracaoContext.jsx    conjunto de questões em revisão no momento
├── pages/                   uma pasta por tela (index.jsx + style.css)
│   ├── login/
│   ├── extrator/
│   ├── revisao/
│   ├── resumo/
│   ├── revisar-depois/
│   └── banco/
├── services/                tudo que fala com a API ou com o navegador
│   ├── supabase.js            cliente do Supabase (só chave pública)
│   ├── api.js                 fetch com token, renovação de sessão, upload com progresso
│   ├── documents.js           rotas da API + adaptadores do JSON (veja abaixo)
│   ├── sessionFiles.js        guarda o arquivo original enviado nesta sessão
│   └── image.js               prepara fotos (rotação, redução, JPEG)
└── data/
    └── mock.js                listas de apoio (sugestões de BNCC e SAEB na revisão)
```

## Telas e rotas

| Rota | Tela | Observação |
|---|---|---|
| `/login` | Login | Única rota pública. |
| `/` | — | Redireciona para `/extrator`. |
| `/extrator` | Extrator | Envio do arquivo e acompanhamento do processamento. |
| `/revisao` | Revisão | Revisa as questões carregadas no `ExtracaoContext`. Se não houver nenhuma, volta para a tela de origem. |
| `/resumo` | Resumo | Fim da revisão: contagem e lista com o status de cada questão. |
| `/revisar-depois` | Revisar depois | Pastas por documento. `?doc=<id>` abre uma pasta. |
| `/banco` | Banco de Questões | `?revisar=1` abre direto a revisão de todas as homologadas. |

## Fluxo principal

```text
Extrator                      API                              Revisão
────────                      ───                              ───────
escolhe arquivo/foto
clica "Iniciar Extração" ──►  POST /documents  (202, devolve o id do documento)
                              statusProcessamento = PENDENTE
consulta a cada 2 s      ──►  GET /documents/:id
                              PENDENTE ... PROCESSADO | ERRO
PROCESSADO: "Revisar N questões" ─────────────────────────────►  edita, salva, aprova/rejeita
ERRO: "Tentar novamente" ──►  POST /documents/:id/retry         PATCH /questions/:id[/approve|/reject]
```

- **De onde as questões chegam à revisão** (`ExtracaoContext`, campo `origem`):
  - `extracao`: logo após extrair um arquivo;
  - `fila`: vindas de "Revisar depois" (a rota de retorno volta para a pasta aberta);
  - `banco`: revisão de questões já homologadas.
- Revisar **uma** questão (botão "Revisar" do card) abre só ela e, ao terminar, volta direto para a tela de origem. Revisar **várias** termina no Resumo.
- "Revisar depois" dentro da revisão só passa para a próxima: a questão continua **pendente no servidor** e reaparece na pasta do documento.
- Status local de cada questão: `pendente`, `aprovada`, `recusada`, `depois`.

## Integração com a API

Base: `${VITE_API_URL}/api/v1`. Todas as chamadas levam `Authorization: Bearer <token do Supabase>`. Se a API responder 401, o front renova a sessão uma vez e tenta de novo; se não adiantar, mostra o motivo.

| Rota | Usada em |
|---|---|
| `POST /documents` (multipart, campo `file`) | Extrator (envio) |
| `GET /documents` | Revisar depois (nome e data dos documentos) |
| `GET /documents/:id` | Extrator (acompanha o status) |
| `POST /documents/:id/retry` | Extrator ("Tentar novamente") |
| `GET /questions/review-queue` | Revisar depois |
| `GET /questions/bank` | Banco de Questões |
| `PATCH /questions/:id` | Revisão ("Salvar" e "Aprovar" gravam só o que mudou) |
| `PATCH /questions/:id/approve` | Revisão (homologar) |
| `PATCH /questions/:id/reject` | Revisão (rejeitar, corpo `{ motivo }`) |
| `GET /documents/:id/file` | **Ainda não existe na API.** Quando existir, o front já mostra o documento original (veja [limitações](#limitações-conhecidas-e-próximos-passos)). |

### Onde fica o "tradutor" do JSON

Só o arquivo **`src/services/documents.js`** conhece o formato do JSON da API. Se um campo mudar de nome no back-end, o ajuste é aqui e nada mais precisa mudar.

Formato atual:

```text
documento: { id, nomeArquivo, statusProcessamento (PENDENTE | PROCESSADO | ERRO), questoes[] }
questão:   { id, enunciado, textoBase, alternativas[], explicacao, componenteCurricular,
             gabaritoCorreto ("A".."E"), descritorSaeb, ehHomologada, status, motivoRejeicao,
             metadata: { bncc, habilidade_bncc, descritor, ano_escolar, dificuldade, prova, source_pages } }
```

O corpo enviado no `PATCH /questions/:id` usa esses mesmos nomes (`saveQuestion`). Se o back-end validar outros nomes, o erro aparece na tela da revisão e a correção também fica nessa função.

## Estilos, tema e celular

- **Tema claro/escuro:** as cores são variáveis CSS em `src/index.css` (`:root` para o claro e `[data-theme='dark']` para o escuro). Para mudar a identidade visual, mexa só nessas variáveis.
- **Estilo por tela:** cada pasta em `pages/` tem o seu `style.css`; os componentes que precisam de estilo próprio têm um `.css` ao lado.
- **Celular:** os ajustes de tela pequena ficam em `src/mobile.css`, carregado **por último** no `main.jsx` para prevalecer sobre os estilos das páginas. Se criar uma tela nova, os ajustes dela para celular entram nesse arquivo.
- **Menu lateral:** em telas largas fica fixo; em telas estreitas vira uma gaveta aberta pelo botão de menu.
- **Foto pelo celular:** o botão "Tirar foto" abre a câmera do aparelho; a foto passa por uma conferência ("Refazer" / "Usar esta foto") e é reduzida (maior lado 2600 px, JPEG) antes do envio, o que deixa o upload bem mais rápido sem prejudicar a leitura do texto.

## Publicar (build)

```bash
npm run build      # gera dist/
npm run preview    # confere localmente
```

- O resultado é um site estático: serve qualquer hospedagem de arquivos estáticos.
- Como o app usa `BrowserRouter`, a hospedagem precisa **redirecionar qualquer caminho para `index.html`** (senão atualizar a página em `/banco` dá 404).
- As variáveis `VITE_*` são embutidas **no momento do build**: configure-as no serviço de hospedagem antes de gerar o build.
- Depois de publicar, coloque a origem exata do front (por exemplo `https://mentary.exemplo.com`) em `CORS_ORIGINS` na API.

## Problemas comuns

| Sintoma | Causa e solução |
|---|---|
| Login mostra `Invalid path specified in request URL` | `VITE_SUPABASE_URL` com `/auth/v1` ou `/` no final. Use só `https://xxxx.supabase.co` e reinicie o Vite. |
| `Failed to resolve import "@supabase/supabase-js"` | Faltou instalar as dependências: `npm install`. |
| Tela em branco ou erro dizendo que `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` não foram definidas | `.env` ausente, com nome errado ou Vite não reiniciado depois de criá-lo. |
| "E-mail ou senha incorretos" | A conta precisa existir em *Authentication → Users* do Supabase e estar confirmada. Ser membro do projeto no painel não cria essa conta. |
| `401` ao enviar o arquivo | A API validou o token em outro projeto Supabase. `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` do front devem ser iguais a `SUPABASE_URL`/`SUPABASE_ANON_KEY` do back-end. |
| Erro de CORS | A origem do front não está em `CORS_ORIGINS` da API (confira a porta: o Vite usa 5173) e a API precisa ser reiniciada. |
| "Não foi possível conectar à API" | A API não está rodando ou `VITE_API_URL` está errado. Teste `GET /health`. |
| Extrator muito tempo em "Processando" | O card mostra `Status no servidor: PENDENTE · Ns`. A IA pode estar lenta (o servidor continua tentando e marca `ERRO` se desistir). Veja o terminal da API e o console do navegador (`[extrator] consulta …`). |
| Webcam não abre | O navegador só libera a câmera em `localhost` ou HTTPS. No celular use o botão normal: ele abre o app da câmera. |
| Erro de import com arquivo acentuado | Não use acentos em nomes de arquivos (ex.: `ExtraçãoContext.jsx` não é encontrado por `import ... from './ExtracaoContext'`). |
| Banco vazio | Só aparecem questões **homologadas**. Aprove as extraídas em "Revisar depois". |
| Nome do arquivo com `Ã§`/`Ã£` | O back-end está lendo o nome do upload em Latin-1. O front corrige na tela, mas o ideal é corrigir no `multer` da API. |

## Limitações conhecidas e próximos passos

- **Documento original ao lado da questão:** o arquivo fica guardado no Storage privado do Supabase, mas a API ainda não tem rota para entregá-lo. Hoje o original só aparece para arquivos enviados **na sessão atual** do navegador. Quando existir `GET /documents/:id/file` (devolvendo `{ url }` com link temporário, ou o próprio arquivo), o front passa a usá-lo sem mudanças (`ensureFile`, em `services/sessionFiles.js`).
- **Data de envio:** só aparece se a API incluir esse campo no documento (o front procura nomes como `criadoEm`, `createdAt`, `dataEnvio`). Caso contrário o card mostra "Data de envio não informada".
- **Listas sem paginação:** Banco e Revisar depois carregam tudo de uma vez. Com muitas questões, será preciso paginar.
- **Fotos de várias páginas:** cada foto vira um arquivo. Para provas com várias páginas, o próximo passo é juntar as fotos em um único PDF antes do envio.
- **Dashboard do coordenador (planejado):** exige um papel `COORDENADOR` e rotas próprias no back-end, porque hoje a API filtra tudo pelo dono dos documentos.
- **Sem testes automatizados** ainda.

## Convenções para quem for mexer

- Textos da interface em português (pt-BR).
- Tudo que depende do formato da API fica em `services/documents.js`; as telas só consomem objetos já normalizados.
- Chamadas HTTP passam sempre por `services/api.js` (nunca `fetch` direto numa tela), para o token e o tratamento de erro valerem em todo lugar.
- Nomes de arquivos e pastas sem acento e sem espaço.
- Estilos novos usam as variáveis de `index.css` (nada de cores fixas), para funcionar nos dois temas.
- `mobile.css` continua sendo o último import do `main.jsx`.
- Antes de abrir PR: `npm run lint` e `npm run build` sem erros.