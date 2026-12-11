# Mentary: guia técnico para desenvolvedores

Este guia cobre o front-end e o backend do Mentary. O repositório contém o front-end React/Vite em `FrontEnd/` e a API Express/Prisma em `mentary-ia-extractor/`. O projeto Supabase compartilhado está marcado como **PRODUCTION**; confirme o destino e o status das migrações antes de qualquer alteração.

## O que existe no repositório

- **Front-end:** login Supabase Auth, extrator/upload, revisão de questões, resumo, fila "Revisar Depois" e Banco de Questões. Os arquivos estão em `FrontEnd/src/`; a API de dados fica em `FrontEnd/src/services/`.
- **Backend:** API Express com autenticação Supabase, upload para Storage privado, extração com Gemini, fila de extração persistente no PostgreSQL, revisão/homologação, simulados e consulta BNCC pela BNCC API.
- **Datas de documentos:** o modelo `Documento` inclui `criadoEm`; a migration `20261210193000_document_created_at` precisa ser aplicada a cada banco que ainda não a tenha.
- **Deploy:** há um endereço de API Render documentado em `TESTES_API.md`. Isso não significa que esteja saudável no momento; confirme `/health` e o painel Render antes de testar. Não há configuração nem URL de hospedagem do front-end registrada neste repositório.
- **Segredos:** credenciais do PostgreSQL, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` e `BNCC_API_KEY` ficam apenas no backend. O front-end usa apenas `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `VITE_API_URL`.

## Limites e cuidados atuais

- As telas do front-end existem e consomem a API, mas não há indicação no repositório de um serviço de hospedagem para elas. Para uso local, inicie o backend e o Vite em terminais separados.
- A URL de API usada nos testes publicados está em `TESTES_API.md`; se `/health` não retornar `{"status":"ok"}`, verifique o estado e os logs do Render.
- A fila persistente reserva tarefas com bloqueio no PostgreSQL (`FOR UPDATE SKIP LOCKED`), permitindo múltiplos workers depois que a migration da fila estiver aplicada no banco. Não faça deploy de código que dependa da fila antes de confirmar `npm run db:status`.
- A curadoria permite editar questões pendentes/rejeitadas e aprová-las após revisão humana; questões homologadas não são editadas diretamente.
- Supabase Auth e acesso ao dashboard Supabase são diferentes: um convite de membro do projeto não cria uma identidade de usuário de teste.

## Acesso dos desenvolvedores ao projeto Supabase

Cada desenvolvedor que precisar administrar o dashboard deve usar a **própria conta Supabase**. Não compartilhe login, senha, códigos de recuperação ou sessões.

1. O responsável pela organização entra no Supabase.
2. Nas configurações da organização, procure **Members**, **Team** ou **Access Control** (os nomes podem variar).
3. Convide o e-mail corporativo/do desenvolvedor e atribua o menor papel compatível com a tarefa. Prefira leitura para consulta; conceda privilégios de desenvolvimento ou administração apenas quando necessários.
4. Se a equipe administrar membros nas configurações do projeto, selecione o papel apropriado e envie o convite.
5. O desenvolvedor aceita o convite usando a própria conta. O acesso ao dashboard e o acesso ao repositório GitHub são concedidos separadamente.

**Importante:** o projeto é de produção. Não conceda acesso de Owner, senha PostgreSQL ou chave `service_role` só para alguém testar o código. Desenvolvedores que não precisem administrar produção devem usar um ambiente Supabase de desenvolvimento separado, com credenciais próprias. Nunca envie segredos em mensagens, commits ou arquivos compartilhados.

## Identidade Auth para testes de desenvolvimento

As rotas protegidas exigem um token Supabase Auth. Para testar localmente, um desenvolvedor autorizado pode usar uma identidade de teste no projeto de desenvolvimento:

1. No projeto Supabase de desenvolvimento, abra **Authentication → Users**.
2. Crie uma conta de teste com e-mail controlado pela equipe e confirme-a conforme a configuração Auth.
3. Use as credenciais dessa conta somente para obter um token durante o teste das rotas. A senha Supabase Auth não é a senha do banco.

A primeira chamada autenticada cria ou vincula o registro correspondente no modelo `usuario`. Não use uma conta real de integrante da equipe em produção para testes de integração. A API não confia em papéis enviados nos metadados do cliente.

## Preparar o ambiente local de desenvolvimento

Requisitos: Git, Node.js/npm compatíveis com o projeto e acesso aprovado às credenciais necessárias. O ambiente Python `.venv` não é usado para iniciar esta API.

1. Obtenha acesso de leitura/escrita ao repositório pelo GitHub, com sua própria conta.
2. Abra um terminal na pasta `mentary-ia-extractor`:

   ```powershell
   cd C:\caminho\para\demo-repository\mentary-ia-extractor
   npm install
   ```

3. Crie `.env` a partir do exemplo somente se ainda não existir, para não sobrescrever credenciais já configuradas:

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   ```

4. Preencha o `.env` local usando credenciais do ambiente de desenvolvimento. Obtenha `SUPABASE_URL` e a chave pública nas configurações do projeto Supabase; obtenha as credenciais PostgreSQL pelo botão **Connect**. A chave Gemini vem do Google AI Studio e deve ser disponibilizada conforme a política de segredos da equipe.

   ```env
   GEMINI_API_KEY=
   GEMINI_MODEL=gemini-3.8-flash
   BNCC_API_KEY=
   DATABASE_URL=
   DIRECT_URL=
   SUPABASE_URL=
   SUPABASE_ANON_KEY=
   SUPABASE_SERVICE_ROLE_KEY=
   SUPABASE_BUCKET=mentary-question-assets
   CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
   PORT=3000
   ```

   Preencha os valores localmente; não copie credenciais de produção para a máquina de desenvolvimento sem autorização expressa. Nunca cole o conteúdo do `.env` em chat, issue ou commit. O `.env` não deve ser versionado. Entregue credenciais por um gerenciador de segredos aprovado; não use um arquivo `.env` compartilhado no Git.

5. `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` e `DIRECT_URL` são credenciais privilegiadas. Só desenvolvedores autorizados a executar um backend confiável devem recebê-las para o ambiente de desenvolvimento. Nunca as coloque no navegador ou em um aplicativo cliente.
6. Use `DATABASE_URL` e `DIRECT_URL` de acordo com o README principal. A conexão Prisma deve permanecer somente no servidor. Não configure um cliente web com a conexão do banco.
7. O bucket precisa continuar **privado**. Não recrie nem torne público o bucket existente.
8. Verifique a configuração. `db:check` e `db:status` conectam ao banco configurado no `.env`; rode-os apenas se esse destino for o ambiente de desenvolvimento autorizado. Esses comandos não aplicam migrações:

   ```powershell
   npm run db:validate
   npm run db:generate
   npm run db:check
   npm run db:status
   ```

   O status `Database schema is up to date!` só é esperado depois que todas as migrations versionadas necessárias àquele ambiente forem aplicadas.

9. Inicie a API:

   ```powershell
   npm run api
   ```

   Deixe esse terminal aberto. Em outro terminal, teste:

   ```powershell
   curl.exe http://localhost:3000/health
   ```

   A resposta esperada é `{"status":"ok"}`. A raiz `http://localhost:3000/` não é uma página web e pode responder `Cannot GET /`.

10. Em outro terminal, inicie o front-end:

    ```powershell
    cd ..\FrontEnd
    npm install
    if (-not (Test-Path .env)) { Copy-Item .env.example .env }
    ```

    Configure o `.env` de `FrontEnd` com `VITE_API_URL=http://localhost:3000`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. Em seguida, rode `npm run dev` e abra a URL indicada pelo Vite (normalmente `http://localhost:5173`). Não coloque nesse arquivo a chave `service_role`, a chave do Gemini/BNCC ou as URLs de conexão do PostgreSQL. Os detalhes estão em [`../FrontEnd/README.md`](../FrontEnd/README.md).

## Testar rotas autenticadas localmente

É necessário ter uma identidade Supabase Auth de teste confirmada no projeto de desenvolvimento e uma chave pública no `.env`. No PowerShell, a partir da pasta `mentary-ia-extractor`, use o script abaixo. Ele pede a senha sem exibi-la e guarda o token apenas na sessão atual do terminal:

```powershell
$envValues = @{}
Get-Content .env | ForEach-Object {
  if ($_ -match '^([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
    $envValues[$Matches[1]] = $Matches[2]
  }
}

$email = Read-Host "E-mail do Supabase Auth"
$securePassword = Read-Host "Senha de Supabase Auth" -AsSecureString
$password = (New-Object System.Net.NetworkCredential("", $securePassword)).Password

$session = Invoke-RestMethod `
  -Method Post `
  -Uri "$($envValues['SUPABASE_URL'])/auth/v1/token?grant_type=password" `
  -Headers @{ apikey = $envValues['SUPABASE_ANON_KEY'] } `
  -ContentType "application/json" `
  -Body (@{ email = $email; password = $password } | ConvertTo-Json)

$token = $session.access_token
Remove-Variable password, securePassword
```

Use um arquivo local real de PDF, PNG ou JPG (limite: 25 MB):

```powershell
$arquivo = "C:\caminho\real\para\avaliacao.pdf"
Test-Path -LiteralPath $arquivo

curl.exe -X POST "http://localhost:3000/api/v1/documents" `
  -H "Authorization: Bearer $token" `
  -F "file=@$arquivo"
```

Uma resposta `202` com o documento indica que o upload foi aceito. Consulte o estado e o resultado:

```powershell
$id = "UUID retornado no upload"
curl.exe "http://localhost:3000/api/v1/documents/$id" `
  -H "Authorization: Bearer $token"
```

Os estados são `PENDENTE`, `PROCESSADO` e `ERRO`. Se ocorrer erro, verifique o terminal da API; um documento em erro pode ser reenviado para processamento sem novo upload:

```powershell
curl.exe -X POST "http://localhost:3000/api/v1/documents/$id/retry" `
  -H "Authorization: Bearer $token"
```

Rotas disponíveis:

| Método e rota | Uso |
|---|---|
| `GET /health` | Verificar se a API local está ativa. |
| `POST /api/v1/documents` | Enviar um arquivo multipart no campo `file`; cria o documento e a tarefa de extração. |
| `GET /api/v1/documents` | Listar documentos próprios, incluindo `criadoEm`, estado da tarefa e questões. |
| `GET /api/v1/documents/:id` | Consultar documento próprio, `criadoEm`, estado da tarefa e questões. |
| `POST /api/v1/documents/:id/retry` | Tentar novamente um processamento com falha, do próprio usuário. |
| `GET /api/v1/questions/review-queue` | Listar questões pendentes para revisão. |
| `GET /api/v1/questions/bank` | Listar questões homologadas. |
| `GET /api/v1/questions/rejected` | Listar questões rejeitadas. |
| `PATCH /api/v1/questions/:id` | Editar questão própria; `codigoBncc` é validado pela BNCC API. |
| `PATCH /api/v1/questions/:id/approve` | Aprovar uma questão própria após revisão humana. |
| `PATCH /api/v1/questions/:id/reject` | Rejeitar uma questão própria com motivo. |
| `GET /api/v1/curriculum/bncc` | Consultar habilidades pela BNCC API; requer `BNCC_API_KEY` no backend. |
| `/api/v1/simulados` | Criar e gerenciar simulados de questões homologadas. |

Não compartilhe `$token`, senha, saída de login ou capturas da barra de endereço que contenham token. Feche a sessão ou revogue-a no Supabase se um token for exposto. Quando fechar o PowerShell, autentique novamente para obter outro token.

## Banco de produção e migrações

O projeto Supabase está marcado como **PRODUCTION**. Não assuma que o banco está sincronizado com o schema atual: o repositório contém migrações posteriores às migrações iniciais/Auth, incluindo a fila persistente e o campo `documento.criado_em`. O status de aplicação dessas migrações deve ser verificado no banco de desenvolvimento e, com autorização, no de produção. `npm run db:status` consulta o estado; não execute `npm run db:migrate` contra produção.

Antes de qualquer alteração futura:

1. faça backup e obtenha aprovação do responsável pelo projeto;
2. crie e revise a migração em um banco local/de desenvolvimento;
3. rode `npm run db:status` e confirme o destino de `DIRECT_URL`;
4. valide a migration e confira que todos os ambientes recebem as alterações na ordem correta;
5. só então use `npm run db:deploy` intencionalmente.

O servidor da API nunca executa migrações automaticamente. Documentos existentes receberão como `criadoEm` o horário em que a migration do campo for aplicada; não há como reconstruir a data real de upload quando ela não foi registrada anteriormente. As consultas Prisma da API são feitas com credencial de servidor privilegiada; a aplicação filtra pelo proprietário, mas RLS não substitui validação e autorização cuidadosas no backend.

## Publicar a API no Render

Os comandos de produção estão configurados no pacote:

- `npm run api` inicia o servidor TypeScript para desenvolvimento local.
- `npm run build` gera o cliente Prisma e compila o backend para `dist/`.
- `npm start` inicia `dist/src/server.js`, sem depender de `tsx` em tempo de execução.

Valide antes de publicar:

```powershell
npm run build
npm run typecheck
npm test
```

### Enviar alterações pelo fluxo da equipe

Não envie alterações diretamente para `develop` ou `main`. Crie uma branch de funcionalidade a partir da branch de desenvolvimento, abra um Pull Request e siga as instruções do [README da raiz](../README.md). Antes de publicar alterações do backend, valide os scripts listados acima e revise se migrations necessárias foram aplicadas ao banco de destino.

### Configurar o serviço Render

Para configurar ou atualizar o serviço da API, use um **Node Web Service** conectado ao repositório. O endpoint atualmente indicado para testes está em `TESTES_API.md`; confirme o estado do serviço no painel Render antes de criar outro. Configure:

- Name: um nome único para a API, por exemplo `mentary-48-squad-api`.
- Language: `Node`.
- Branch: `develop`.
- Root Directory: `mentary-ia-extractor`
- Build Command: `npm ci --include=dev && npm run build`
- Start Command: `npm start`
- Health Check Path: `/health`
- Comece com uma instância; só aumente depois de confirmar no banco as migrations da fila persistente e dimensionar os recursos.

O deploy do Render pode ter custo. Confira o preço exibido no painel e obtenha aprovação da equipe antes de criar um serviço pago.

Adicione as variáveis diretamente nas configurações de ambiente do serviço Render. Use valores fornecidos por um responsável autorizado, sem copiá-los para o Git:

| Variável | Uso |
|---|---|
| `GEMINI_API_KEY` | Chave do Gemini para extração. |
| `BNCC_API_KEY` | Chave da BNCC API usada pelo backend para consultar e validar habilidades. |
| `DATABASE_URL` | Conexão PostgreSQL da API. |
| `DIRECT_URL` | Conexão usada pela CLI do Prisma; não é necessária no runtime, mas pode ser cadastrada para operações administrativas. |
| `SUPABASE_URL` | URL do projeto Supabase. |
| `SUPABASE_ANON_KEY` | Chave pública usada para validar sessões Auth. |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave privilegiada usada pelo backend para o bucket privado; nunca expor ao frontend. |
| `SUPABASE_BUCKET` | Nome do bucket privado, atualmente `mentary-question-assets`. |
| `CORS_ORIGINS` | Origem exata do front-end quando publicado; não abra CORS para qualquer origem. |

O Render fornece a variável `PORT`; não fixe outra porta no painel. Não configure segredos no Dockerfile, em comandos de build, no repositório ou no código do navegador. Não inclua comandos de migração no build ou início: o banco de produção já está atualizado.

Após o deploy, valide o endereço público:

```text
https://<endereco-do-servico>/health
```

A resposta esperada é `{"status":"ok"}`. O worker consome tarefas da fila persistente no PostgreSQL e renova suas reservas; depois de confirmar as migrations no banco, múltiplas instâncias podem disputar tarefas com `FOR UPDATE SKIP LOCKED`. Um plano que suspende o serviço pausa o processamento até ele voltar.

### Publicar o front-end

O front-end está no diretório `FrontEnd/`, mas o repositório não registra um serviço/URL de hospedagem para ele. Para publicá-lo, use um serviço estático compatível com Vite, com diretório raiz `FrontEnd`, build `npm ci && npm run build` e diretório de saída `dist`. Configure `VITE_API_URL` com a origem HTTPS do backend, `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas variáveis de build. Depois, configure a origem HTTPS publicada em `CORS_ORIGINS` no backend e as URLs de redirecionamento/autenticação no Supabase. Nunca use a chave `service_role` ou credenciais de servidor no front-end.

## Validação feita

Para validar o backend, rode `npm run db:validate`, `npm run db:generate`, `npm run typecheck`, `npm test` e `npm run build` na pasta `mentary-ia-extractor`. Para validar o front-end, rode `npm run lint` e `npm run build` na pasta `FrontEnd`. Testes locais não confirmam por si só que o banco de produção tem migrations aplicadas nem que os serviços hospedados estão saudáveis.
