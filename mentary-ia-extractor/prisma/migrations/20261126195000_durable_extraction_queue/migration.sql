CREATE TYPE "status_tarefa_extracao" AS ENUM ('AGUARDANDO', 'PROCESSANDO', 'CONCLUIDA', 'ERRO');

CREATE TABLE "tarefa_extracao" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "documento_id" UUID NOT NULL,
  "status" "status_tarefa_extracao" NOT NULL DEFAULT 'AGUARDANDO',
  "tentativas" INTEGER NOT NULL DEFAULT 0,
  "max_tentativas" INTEGER NOT NULL DEFAULT 5,
  "disponivel_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reservado_em" TIMESTAMP(3),
  "lock_token" UUID,
  "ultimo_erro" TEXT,
  "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "tarefa_extracao_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tarefa_extracao_documento_id_fkey"
    FOREIGN KEY ("documento_id") REFERENCES "documento"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "tarefa_extracao_tentativas_check"
    CHECK ("tentativas" >= 0 AND "max_tentativas" > 0)
);

CREATE UNIQUE INDEX "tarefa_extracao_documento_id_key" ON "tarefa_extracao"("documento_id");
CREATE INDEX "tarefa_extracao_status_disponivel_em_criado_em_idx"
  ON "tarefa_extracao"("status", "disponivel_em", "criado_em");
CREATE INDEX "tarefa_extracao_status_reservado_em_idx"
  ON "tarefa_extracao"("status", "reservado_em");
