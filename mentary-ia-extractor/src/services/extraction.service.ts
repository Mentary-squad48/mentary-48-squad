import { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';
import {
  extrairDeImagemBuffer,
  extrairDePDFBuffer,
  type QuestaoMentary,
} from './extractor.js';
import {
  aplicarHabilidadeBnccValidada,
  buscarHabilidadeBncc,
  normalizeCodigoBncc,
  type HabilidadeBncc,
} from './bncc.service.js';
import { downloadStoredFile, type StoredAsset } from './storage.js';

function answerLetter(index: number | null, optionCount: number): string | null {
  if (index === null || index < 0 || index >= optionCount || index >= 26) {
    return null;
  }
  return String.fromCharCode(65 + index);
}

function prismaJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function extractDocumentQuestions(documentId: string): Promise<Prisma.QuestaoCreateManyInput[]> {
  const document = await prisma.documento.findUnique({ where: { id: documentId } });
  if (!document || !document.storageBucket || !document.storagePath || !document.contentType) {
    throw new Error(`Documento ${documentId} sem referência completa ao arquivo armazenado.`);
  }

  const asset: StoredAsset = {
    bucket: document.storageBucket,
    path: document.storagePath,
    contentType: document.contentType,
    originalName: document.nomeArquivo,
  };
  const fileBuffer = await downloadStoredFile(asset);
  let questions: QuestaoMentary[];
  if (document.contentType === 'application/pdf') {
    questions = await extrairDePDFBuffer(fileBuffer);
  } else {
    questions = await extrairDeImagemBuffer(fileBuffer, document.contentType);
  }

  const suggestedCodes = [...new Set(questions
    .map((question) => normalizeCodigoBncc(question.metadata?.bncc))
    .filter((codigo): codigo is string => codigo !== null))];
  const skillsByCode = new Map<string, HabilidadeBncc | null>();
  for (const codigo of suggestedCodes) {
    skillsByCode.set(codigo, await buscarHabilidadeBncc(codigo));
  }

  return questions.map((question) => ({
    documentoId: document.id,
    enunciado: question.title,
    textoBase: question.texto_base,
    alternativas: prismaJson(question.answer_options),
    explicacao: question.answers_explanation,
    componenteCurricular: question.subjects,
    gabaritoCorreto: answerLetter(question.correct_answer_index, question.answer_options.length),
    descritorSaeb: question.metadata?.descritor ?? null,
    metadata: prismaJson(aplicarHabilidadeBnccValidada(
      question.metadata ?? {},
      skillsByCode.get(normalizeCodigoBncc(question.metadata?.bncc) ?? '') ?? undefined,
    )),
  }));
}
