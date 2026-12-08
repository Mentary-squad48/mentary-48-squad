import { randomUUID } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import { extractDocumentQuestions } from './extraction.service.js';

const POLL_INTERVAL_MS = 5_000;
const LEASE_DURATION_MS = 15 * 60 * 1_000;
const HEARTBEAT_INTERVAL_MS = 60 * 1_000;
const MAX_ATTEMPTS = 5;

type ClaimedTask = {
  id: string;
  documentoId: string;
  tentativas: number;
  maxTentativas: number;
  lockToken: string;
};

let workerLoop: Promise<void> | undefined;
let stopRequested = false;

export function retryDelayMs(attempt: number): number {
  return Math.min(30_000 * (2 ** Math.max(0, attempt - 1)), 15 * 60_000);
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function ensurePendingDocumentsQueued(): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "tarefa_extracao" ("documento_id")
    SELECT "id"
    FROM "documento"
    WHERE "status_processamento" = 'PENDENTE'
      AND "storage_path" IS NOT NULL
    ON CONFLICT ("documento_id") DO NOTHING
  `;
}

async function failExpiredExhaustedTasks(): Promise<void> {
  const cutoff = new Date(Date.now() - LEASE_DURATION_MS);
  const expiredTasks = await prisma.tarefaExtracao.findMany({
    where: {
      status: 'PROCESSANDO',
      reservadoEm: { lt: cutoff },
      tentativas: { gte: MAX_ATTEMPTS },
    },
    select: { id: true, documentoId: true, lockToken: true },
  });

  for (const task of expiredTasks) {
    await prisma.$transaction(async (transaction) => {
      const result = await transaction.tarefaExtracao.updateMany({
        where: {
          id: task.id,
          status: 'PROCESSANDO',
          lockToken: task.lockToken,
          reservadoEm: { lt: cutoff },
          tentativas: { gte: MAX_ATTEMPTS },
        },
        data: {
          status: 'ERRO',
          lockToken: null,
          reservadoEm: null,
          ultimoErro: `Worker interrompido em todas as ${MAX_ATTEMPTS} tentativas.`,
        },
      });
      if (result.count > 0) {
        await transaction.documento.updateMany({
          where: { id: task.documentoId, statusProcessamento: 'PENDENTE' },
          data: { statusProcessamento: 'ERRO' },
        });
      }
    });
  }
}

async function claimNextTask(): Promise<ClaimedTask | undefined> {
  const lockToken = randomUUID();
  const tasks = await prisma.$queryRaw<ClaimedTask[]>`
    WITH candidate AS (
      SELECT "id"
      FROM "tarefa_extracao"
      WHERE (
        "status" = 'AGUARDANDO'
        AND "disponivel_em" <= CURRENT_TIMESTAMP
        AND "tentativas" < "max_tentativas"
      ) OR (
        "status" = 'PROCESSANDO'
        AND "reservado_em" < CURRENT_TIMESTAMP - (${LEASE_DURATION_MS} * INTERVAL '1 millisecond')
        AND "tentativas" < "max_tentativas"
      )
      ORDER BY "criado_em" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE "tarefa_extracao" AS task
    SET
      "status" = 'PROCESSANDO',
      "tentativas" = task."tentativas" + 1,
      "reservado_em" = CURRENT_TIMESTAMP,
      "lock_token" = ${lockToken}::uuid,
      "atualizado_em" = CURRENT_TIMESTAMP
    FROM candidate
    WHERE task."id" = candidate."id"
    RETURNING
      task."id"::text AS "id",
      task."documento_id"::text AS "documentoId",
      task."tentativas" AS "tentativas",
      task."max_tentativas" AS "maxTentativas",
      task."lock_token"::text AS "lockToken"
  `;
  return tasks[0];
}

async function completeTask(task: ClaimedTask, questionRows: Prisma.QuestaoCreateManyInput[]): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const document = await transaction.documento.findUnique({
      where: { id: task.documentoId },
      select: { statusProcessamento: true },
    });
    if (!document) {
      throw new Error(`Documento ${task.documentoId} não encontrado ao concluir a extração.`);
    }

    const taskUpdate = await transaction.tarefaExtracao.updateMany({
      where: { id: task.id, status: 'PROCESSANDO', lockToken: task.lockToken },
      data: {
        status: 'CONCLUIDA',
        lockToken: null,
        reservadoEm: null,
        ultimoErro: null,
      },
    });
    if (taskUpdate.count === 0) {
      throw new Error(`A reserva da tarefa ${task.id} expirou antes da conclusão.`);
    }

    if (document.statusProcessamento === 'PROCESSADO') {
      return;
    }
    if (document.statusProcessamento !== 'PENDENTE') {
      throw new Error(`Documento ${task.documentoId} não está pendente para processamento.`);
    }

    const documentUpdate = await transaction.documento.updateMany({
      where: { id: task.documentoId, statusProcessamento: 'PENDENTE' },
      data: { statusProcessamento: 'PROCESSADO' },
    });
    if (documentUpdate.count === 0) {
      throw new Error(`O estado do documento ${task.documentoId} mudou durante o processamento.`);
    }
    if (questionRows.length > 0) {
      await transaction.questao.createMany({ data: questionRows });
    }
  }, { maxWait: 15_000, timeout: 60_000 });
}

async function recordTaskFailure(task: ClaimedTask, error: unknown): Promise<void> {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const terminal = task.tentativas >= task.maxTentativas;
  const updatedAt = new Date();
  await prisma.$transaction(async (transaction) => {
    const result = await transaction.tarefaExtracao.updateMany({
      where: { id: task.id, status: 'PROCESSANDO', lockToken: task.lockToken },
      data: {
        status: terminal ? 'ERRO' : 'AGUARDANDO',
        disponivelEm: terminal
          ? updatedAt
          : new Date(updatedAt.getTime() + retryDelayMs(task.tentativas)),
        reservadoEm: null,
        lockToken: null,
        ultimoErro: errorMessage.slice(0, 4_000),
      },
    });

    if (result.count > 0 && terminal) {
      await transaction.documento.updateMany({
        where: { id: task.documentoId, statusProcessamento: 'PENDENTE' },
        data: { statusProcessamento: 'ERRO' },
      });
    }
  });

  if (terminal) {
    console.error(`Extração do documento ${task.documentoId} falhou após ${task.tentativas} tentativas:`, error);
  } else {
    console.error(
      `Falha na tentativa ${task.tentativas}/${task.maxTentativas} do documento ${task.documentoId}; ` +
      `nova tentativa em ${retryDelayMs(task.tentativas)} ms:`,
      error,
    );
  }
}

async function processTask(task: ClaimedTask): Promise<void> {
  const heartbeat = setInterval(() => {
    void prisma.tarefaExtracao.updateMany({
      where: { id: task.id, status: 'PROCESSANDO', lockToken: task.lockToken },
      data: { reservadoEm: new Date() },
    }).then((result) => {
      if (result.count === 0) {
        console.error(`A reserva da tarefa ${task.id} não está mais ativa.`);
      }
    }).catch((error: unknown) => {
      console.error(`Falha ao renovar a reserva da tarefa ${task.id}:`, error);
    });
  }, HEARTBEAT_INTERVAL_MS);

  try {
    const document = await prisma.documento.findUnique({
      where: { id: task.documentoId },
      select: { statusProcessamento: true },
    });
    if (document?.statusProcessamento === 'PROCESSADO') {
      await completeTask(task, []);
      return;
    }
    if (!document) {
      throw new Error(`Documento ${task.documentoId} não encontrado.`);
    }
    if (document.statusProcessamento !== 'PENDENTE') {
      throw new Error(`Documento ${task.documentoId} não está pendente.`);
    }

    const questions = await extractDocumentQuestions(task.documentoId);
    await completeTask(task, questions);
  } catch (error) {
    await recordTaskFailure(task, error);
  } finally {
    clearInterval(heartbeat);
  }
}

async function runWorker(): Promise<void> {
  console.log('Worker persistente de extração iniciado.');
  let bootstrapped = false;
  while (!stopRequested) {
    try {
      if (!bootstrapped) {
        await ensurePendingDocumentsQueued();
        bootstrapped = true;
      }
      await failExpiredExhaustedTasks();
      const task = await claimNextTask();
      if (task) {
        await processTask(task);
      } else {
        await wait(POLL_INTERVAL_MS);
      }
    } catch (error) {
      console.error('Falha no worker persistente de extração:', error);
      await wait(POLL_INTERVAL_MS);
    }
  }
  console.log('Worker persistente de extração encerrado.');
}

export function startExtractionWorker(): void {
  if (workerLoop) return;
  stopRequested = false;
  workerLoop = runWorker().finally(() => {
    workerLoop = undefined;
  });
}

export async function stopExtractionWorker(): Promise<void> {
  stopRequested = true;
  await workerLoop;
}

export async function retryExtractionTask(documentId: string, usuarioId: string): Promise<boolean> {
  return prisma.$transaction(async (transaction) => {
    const documentUpdate = await transaction.documento.updateMany({
      where: {
        id: documentId,
        usuarioId,
        statusProcessamento: 'ERRO',
        storagePath: { not: null },
      },
      data: { statusProcessamento: 'PENDENTE' },
    });
    if (documentUpdate.count === 0) return false;

    await transaction.tarefaExtracao.upsert({
      where: { documentoId: documentId },
      create: { documentoId: documentId },
      update: {
        status: 'AGUARDANDO',
        tentativas: 0,
        maxTentativas: MAX_ATTEMPTS,
        disponivelEm: new Date(),
        reservadoEm: null,
        lockToken: null,
        ultimoErro: null,
      },
    });
    return true;
  });
}
