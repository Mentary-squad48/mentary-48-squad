# Extrator de questões e banco de dados Mentary

Este projeto extrai questões de textos, imagens e PDFs usando o Gemini. O PostgreSQL é acessado pelo Prisma. Redis/BullMQ não é necessário.

## Conectar ao PostgreSQL do Supabase

1. No Supabase, abra **Connect** e copie as URLs de conexão PostgreSQL. Mantenha a senha do projeto em segurança.
2. Na pasta `mentary-ia-extractor`, copie `.env.example` para `.env`, se ainda não tiver esse arquivo. Preserve valores já configurados, como `GEMINI_API_KEY`.
3. Configure:
   - `DATABASE_URL` com a URL de conexão da aplicação. O pooler de sessão do Supabase é adequado para um backend Node persistente.
   - `DIRECT_URL` com uma conexão direta para as migrações Prisma. Se a conexão direta não funcionar por falta de suporte a IPv6, use o pooler de sessão do Supabase, não o pooler de transação.
   - Codifique em URL os caracteres reservados que existirem na senha do banco.
4. Valide o modelo Prisma e gere o cliente:

   ```cmd
   npm run db:validate
   npm run db:generate
   ```

5. Teste a conexão sem alterar o banco:

   ```cmd
   npm run db:check
   ```

O verificador informa se o `pgvector` está habilitado. Se não estiver, habilite-o em **Database → Extensions** no Supabase (ou no SQL Editor com `CREATE EXTENSION IF NOT EXISTS vector;`) antes de aplicar uma migração que dependa da extensão.

## Esquema e migrações

`prisma/schema.prisma` modela as sete entidades funcionais da entrega: Usuario, Documento, Questao, Simulado, ItemSimulado, RespostaSimulado e PlanoRecomposicaoIa. Também inclui `TarefaExtracao`, usada pela fila persistente de processamento. `Questao.embedding` é uma coluna opcional `vector(768)` para o `text-embedding-004` do Gemini, conforme a arquitetura. Um índice HNSW de cosseno é criado por SQL personalizado, porque o Prisma ainda não representa essa definição de índice pgvector.

A migração inicial está em `prisma/migrations/20261022180000_init/migration.sql`. Ela cria as tabelas no esquema `public` e habilita o pgvector. Essa migração já foi aplicada ao projeto Supabase `main — PRODUCTION`. Revise toda nova migração e faça backup do banco antes de aplicá-la intencionalmente em produção.

Como esse é um projeto de produção, não use `prisma migrate dev` nele. Depois de confirmar a migração e fazer backup, use:

```cmd
npm run db:status
npm run db:deploy
```

Para futuras alterações, crie migrações em um PostgreSQL local/de desenvolvimento usando `npm run db:migrate`, revise e registre a migração no Git e, depois, aplique as migrações aprovadas com `npm run db:deploy`. Se não houver um banco separado para desenvolvimento, não faça experimentos diretamente em produção.

O esquema segue a entrega e agora inclui a referência opcional ao usuário do Supabase Auth, referências aos objetos privados do Storage e campos opcionais de resposta e SAEB, para que resultados incompletos da IA possam permanecer como rascunhos. Questões começam com `eh_homologada = false`.

A migração inicial habilita Row Level Security (RLS) em todas as tabelas públicas e não cria políticas de acesso público. Isso bloqueia intencionalmente o acesso pelas funções `anon` e `authenticated` do Supabase até que a autenticação Mentary e as políticas por usuário sejam implementadas. A conexão PostgreSQL confiável do Prisma é exclusiva do servidor e nunca deve ser exposta no navegador. Não adicione políticas permissivas com `USING (true)` como atalho.

## Consultar habilidades BNCC

O catálogo BNCC não é armazenado nem importado no PostgreSQL. As consultas e a validação de códigos usam a [BNCC API](https://bncc.api.br), uma iniciativa independente e sem vínculo com o MEC. Crie uma conta, verifique o e-mail e gere uma chave no [portal da BNCC API](https://bncc.api.br/portal/signup); configure-a como `BNCC_API_KEY` no `.env` local ou como segredo do backend em produção. Não exponha essa chave no navegador nem a envie ao Git.

O backend consulta a API determinística para códigos e listagens. O parâmetro `q` usa busca semântica com IA, identificada na resposta como não oficial; os códigos sugeridos nessa busca são confirmados pela consulta determinística antes de serem retornados como habilidades. O extrator também verifica códigos sugeridos pela IA, e a curadoria valida o `codigoBncc` antes de associá-lo à questão. Não é necessário criar tabela, aplicar migração ou importar habilidades BNCC.

## Extrair questões

Instale as dependências com `npm install`, configure `GEMINI_API_KEY` e `BNCC_API_KEY` e execute:

```cmd
npm run extract
```

O teste de exemplo chama o Gemini e imprime o JSON das questões extraídas. PDFs são renderizados página a página em pequenos lotes sobrepostos para dar suporte a páginas digitalizadas. O tamanho dos lotes e a concorrência podem ser configurados com `PDF_PAGE_BATCH_SIZE`, `PDF_PAGE_OVERLAP` e `PDF_BATCH_CONCURRENCY`. Por padrão, um PDF de 60 páginas é dividido em 15 lotes.

## API de extração autenticada

Copie `.env.example` para `.env` e configure `GEMINI_API_KEY`, `BNCC_API_KEY`, `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`. O bucket privado atual é `mentary-question-assets`; `CORS_ORIGINS` e `PORT` já têm valores padrão para desenvolvimento local. O arquivo `.env.example` corresponde à API e ao fluxo de extração atuais. Mantenha as chaves `service_role` e BNCC API somente no backend.

O código do backend está organizado em `src/`: as rotas ficam em `src/routes`, a validação dos tokens Supabase em `src/middleware`, e a lógica do banco, Storage e extração em `src/lib` e `src/services`. O esquema, as migrações e a configuração Prisma permanecem na raiz do pacote para que a CLI do Prisma os encontre.

```text
src/
  lib/             cliente Prisma
  middleware/      autenticação Supabase Auth
  routes/          rotas HTTP
  services/        extração, Storage e operações de usuário
  app.ts           middlewares e registro de rotas Express
  server.ts        inicialização, retomada de tarefas e encerramento
scripts/           diagnóstico do banco
tests/             testes automatizados
prisma/            esquema e migrações versionadas
```

Inicie a API a partir desta pasta:

```cmd
npm run api
```

A API aceita tokens de acesso do Supabase Auth no cabeçalho `Authorization`.

- Para executar os testes passo a passo com Postman, consulte [TESTES_API.md](./TESTES_API.md).
- Para consultar os modelos Gemini registrados e os resultados observados, consulte [MODELOS_IA_E_TESTES.md](./MODELOS_IA_E_TESTES.md).
- `POST /api/v1/documents` — envia um arquivo multipart no campo `file` (PDF, PNG ou JPG; máximo de 25 MB). Retorna `202` enquanto a extração é executada.
- `GET /api/v1/documents` — lista os documentos e as questões extraídas do usuário autenticado, incluindo `criadoEm` em cada documento.
- `GET /api/v1/documents/:id` — consulta o estado, `criadoEm` e as questões de um documento pertencente ao usuário.
- `POST /api/v1/documents/:id/retry` — tenta processar novamente um documento com falha usando o arquivo armazenado.
- `GET /api/v1/questions/review-queue` — lista as questões pendentes de revisão, de documentos processados e pertencentes ao usuário autenticado.
- `GET /api/v1/questions/:id` — consulta uma questão do usuário autenticado.
- `PATCH /api/v1/questions/:id` — edita enunciado, texto-base, alternativas, explicação, gabarito, componente curricular, descritor SAEB e metadados; use `codigoBncc` para consultar e associar uma habilidade pela BNCC API.
- `PATCH /api/v1/questions/:id/approve` — valida os dados mínimos e homologa a questão, registrando o validador e a data da decisão.
- `PATCH /api/v1/questions/:id/reject` — rejeita uma questão com motivo, registrando rastreabilidade da decisão.
- `GET /api/v1/questions/rejected` — lista as questões rejeitadas do usuário.
- `GET /api/v1/questions/bank` — lista somente as questões homologadas que compõem o Banco de Questões ativo.
- `GET /api/v1/curriculum/bncc` — consulta a BNCC API por `codigo`, busca semântica `q`, `componenteCurricular`, `areaConhecimento` e `anoEscolar`, com paginação `page`/`pageSize`; configure `BNCC_API_KEY` no backend.
- `GET /api/v1/simulados/questions` — pesquisa questões homologadas com filtros `componenteCurricular`, `anoEscolar`, `bncc`, `descritorSaeb`, `dificuldade` e paginação `page`/`pageSize`.
- `POST /api/v1/simulados` — monta um simulado em ordem a partir de questões homologadas da conta.
- `GET /api/v1/simulados` e `GET /api/v1/simulados/:id` — lista os simulados do usuário ou consulta seus detalhes com questões ordenadas.
- `GET /api/v1/simulados/:id/analytics` — agrega as respostas dos alunos (`resposta_simulado`): média geral, acerto por habilidade BNCC e descritor SAEB, distribuição das alternativas por questão (com índice de divergência) e aproveitamento/lacunas por aluno.
- `PUT /api/v1/simulados/:id/questions` — substitui/reordena as questões de um simulado ainda não publicado.
- `POST /api/v1/simulados/:id/validate` — verifica questões, alternativas e gabaritos, retornando distribuição por dificuldade, descritor e gabarito.
- `POST /api/v1/simulados/:id/publish` — publica somente um simulado previamente validado sem erros impeditivos.
- `GET /health` — verifica se o processo da API está ativo.

Consulte o endpoint do documento até o estado mudar para `PROCESSADO` ou `ERRO`. Se houver falha, tente novamente pela rota de retry. Novas contas Auth recebem o papel `DOCENTE`; a API não aceita a atribuição de papel por metadados enviados pelo cliente. As consultas Prisma são filtradas pela propriedade do usuário. O RLS continua habilitado para as APIs públicas do Supabase; o Prisma usa uma conexão confiável exclusiva do servidor.

As tarefas de extração ficam persistidas em `tarefa_extracao`. O worker reserva cada tarefa atomicamente no PostgreSQL, renova a reserva durante o processamento e pode retomar tarefas abandonadas após reinícios. Falhas recebem até cinco tentativas com espera crescente; depois disso, o documento vai para `ERRO` e pode ser reenfileirado pela rota de retry. A fila suporta múltiplas instâncias do worker com `FOR UPDATE SKIP LOCKED`. As consultas de documentos também retornam o estado da tarefa e o último erro. A API não aplica migrações automaticamente.

A migração `prisma/migrations/20261023120000_auth_extraction_api/migration.sql` já foi aplicada ao projeto Supabase de produção. Revise e faça backup de produção antes de aplicar qualquer migração futura.

## Publicar a API no Render

O pacote inclui uma compilação de produção (`npm run build`) e um comando para iniciar (`npm start`). Antes de publicar, registre as alterações no Git e envie-as para a branch que o Render usará.

Crie um serviço **Node Web Service** com:

- Diretório raiz: `mentary-ia-extractor`
- Comando de compilação: `npm ci --include=dev && npm run build`
- Comando de início: `npm start`
- Caminho de verificação de integridade: `/health`

Configure as credenciais como variáveis de ambiente do serviço Render, não no Git: `GEMINI_API_KEY`, `BNCC_API_KEY`, `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_BUCKET`. Como o front-end já existe em `../FrontEnd`, configure `CORS_ORIGINS` com a origem exata onde ele estiver hospedado; para desenvolvimento local, mantenha `http://localhost:5173` e `http://127.0.0.1:5173`. O Render fornece `PORT`; não defina a porta diretamente no código. Não configure `NODE_ENV=production` durante a compilação se isso fizer o npm omitir as ferramentas de desenvolvimento necessárias para compilar.

Não execute migrações do banco durante a compilação ou a inicialização. A fila persistente evita perder tarefas em reinícios, mas o worker ainda consome recursos da instância web e uma suspensão do plano gratuito pausa o processamento até o serviço voltar. Dimensione a concorrência e os recursos de acordo com o volume de extrações.

Essas instruções publicam apenas o backend. O front-end React/Vite é mantido separadamente em [`../FrontEnd`](../FrontEnd/README.md); para publicá-lo, configure `VITE_API_URL`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no serviço de hospedagem do front-end. A chave `anon`/publishable é pública; não use `SUPABASE_SERVICE_ROLE_KEY` no navegador.

Para acesso dos desenvolvedores, configuração local, testes Auth e upload, além de orientações de segurança, consulte [GUIA_ACESSO_E_CONTINUIDADE.md](./GUIA_ACESSO_E_CONTINUIDADE.md).

## Segurança

- `.env` é ignorado pelo Git. Nunca registre no Git a senha do banco, a chave de serviço do Supabase ou as chaves de API do Gemini e da BNCC.
- Mantenha conexões de banco, credenciais `service_role` e `BNCC_API_KEY` somente em processos confiáveis do backend; nunca as coloque no código do navegador.
- O tempo real de processamento depende da complexidade do arquivo, da cota/disponibilidade do Gemini e da concorrência. A meta de 15 minutos precisa ser medida com PDFs representativos.
