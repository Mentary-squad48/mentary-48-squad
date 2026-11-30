import { api, apiUpload } from './api'

const LETTERS = ['A', 'B', 'C', 'D', 'E']

/* =====================================================================
   Adaptadores: ÚNICO lugar que conhece o formato do JSON da API.
   Formato real (confirmado): documento { id, nomeArquivo, statusProcessamento, questoes[] }
   questão { id, enunciado, textoBase, alternativas[], explicacao, componenteCurricular,
             gabaritoCorreto, descritorSaeb, ehHomologada, status, motivoRejeicao, metadata{} }
   ===================================================================== */

const norm = (v) =>
  String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

function pick(obj, keys) {
  for (const k of keys) if (obj?.[k] !== undefined && obj?.[k] !== null) return obj[k]
  return undefined
}

function toList(data) {
  const list = Array.isArray(data)
    ? data
    : (data?.data ?? data?.items ?? data?.questoes ?? data?.questions ?? data?.documentos ?? data?.documents)
  return Array.isArray(list) ? list : []
}

// Nomes de arquivo com acento podem chegar como "AvaliaÃ§Ã£o" (UTF-8 lido como Latin-1). Desfaz isso.
function fixEncoding(text) {
  const s = String(text ?? '')
  if (!/[ÃÂ][\u0080-\u00BF]/.test(s)) return s
  const codes = [...s].map((c) => c.charCodeAt(0))
  if (codes.some((c) => c > 255)) return s
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(codes))
  } catch {
    return s
  }
}

/* ---------- Alternativas e gabarito ---------- */

const CORRECT_FLAGS = ['ehCorreta', 'correta', 'certa', 'isCorrect']

function parseAlternativas(raw) {
  let items = []
  if (Array.isArray(raw)) items = raw
  else if (raw && typeof raw === 'object') items = Object.keys(raw).sort().map((k) => raw[k])

  const textos = items.map((a) =>
    typeof a === 'string' ? a : (pick(a, ['texto', 'text', 'descricao', 'conteudo']) ?? ''),
  )
  const flagged = items.findIndex((a) => a && typeof a === 'object' && CORRECT_FLAGS.some((f) => a[f] === true))

  return { textos: textos.length ? textos : ['', '', '', ''], flagged: flagged >= 0 ? flagged : null }
}

function parseGabarito(raw, textos) {
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw === 'number') return raw >= 0 && raw < textos.length ? raw : null

  const text = String(raw).trim()
  const letter = text.match(/^(?:alternativa\s*)?([A-E])\b/i) // "B", "b)", "Alternativa B"
  if (letter) return LETTERS.indexOf(letter[1].toUpperCase())

  const byText = textos.findIndex((t) => norm(t) === norm(text))
  return byText >= 0 ? byText : null
}

/* ---------- Texto amigável ("FACIL" -> "Fácil") ---------- */

const KNOWN = {
  FACIL: 'Fácil',
  MEDIO: 'Médio',
  DIFICIL: 'Difícil',
  LINGUA_PORTUGUESA: 'Língua Portuguesa',
  MATEMATICA: 'Matemática',
  CIENCIAS: 'Ciências',
  HISTORIA: 'História',
  GEOGRAFIA: 'Geografia',
}

export function formatLabel(value) {
  if (!value) return ''
  const s = String(value).trim()
  const key = s.toUpperCase().replace(/\s+/g, '_')
  if (KNOWN[key]) return KNOWN[key]
  if (s === s.toUpperCase() && /^[A-Z_ ]{3,}$/.test(s)) {
    const t = s.toLowerCase().replace(/_/g, ' ')
    return t.charAt(0).toUpperCase() + t.slice(1)
  }
  return s
}

/* ---------- Edições ---------- */

// O que o usuário pode alterar na revisão.
const editable = (q) => ({
  apoio: q.apoio,
  enunciado: q.enunciado,
  alternativas: q.alternativas,
  gabarito: q.gabarito,
  explicacao: q.explicacao,
})

export const snapshotOf = (q) => JSON.stringify(editable(q))
export const isDirty = (q) => snapshotOf(q) !== q.snapshot

/* ---------- Normalização ---------- */

export function normalizeQuestion(raw) {
  const meta = raw.metadata ?? {}
  const { textos, flagged } = parseAlternativas(pick(raw, ['alternativas', 'opcoes']))
  const gabarito =
    parseGabarito(pick(raw, ['gabaritoCorreto', 'gabarito', 'respostaCorreta', 'alternativaCorreta']), textos) ?? flagged

  const homologada = !!pick(raw, ['ehHomologada', 'homologada'])
  const rejeitada = String(raw.status ?? '').toUpperCase().startsWith('REJEIT')

  const q = {
    id: raw.id,
    serverId: raw.id,
    homologada,
    status: homologada ? 'aprovada' : rejeitada ? 'recusada' : 'pendente',
    motivo: raw.motivoRejeicao ?? '',
    apoio: pick(raw, ['textoBase', 'textoApoio', 'apoio']) ?? '',
    enunciado: raw.enunciado ?? '',
    alternativas: textos,
    gabarito,
    explicacao: raw.explicacao ?? '',
    disciplina: pick(raw, ['componenteCurricular', 'disciplina']) ?? '',
    bncc: pick(raw, ['bncc', 'codigoBncc']) ?? pick(meta, ['bncc', 'habilidade_bncc']) ?? '',
    saeb: pick(raw, ['descritorSaeb', 'saeb']) ?? pick(meta, ['descritor']) ?? '',
    dificuldade: raw.dificuldade ?? meta.dificuldade ?? '',
    ano: pick(raw, ['anoEscolar', 'ano']) ?? meta.ano_escolar ?? '',
    prova: meta.prova ?? '',
    paginas: Array.isArray(meta.source_pages) ? meta.source_pages : [],
    documentoId: pick(raw, ['documentoId', 'documento_id']) ?? raw.documento?.id ?? null,
    documentoNome: fixEncoding(
      pick(raw.documento ?? {}, ['nomeArquivo', 'nome']) ?? pick(raw, ['nomeArquivo', 'documentoNome']) ?? '',
    ),
  }
  q.snapshot = snapshotOf(q)
  return q
}

export function normalizeDocument(raw) {
  const d = raw?.data ?? raw?.documento ?? raw
  const nome = fixEncoding(pick(d, ['nomeArquivo', 'nomeOriginal', 'nome', 'titulo', 'fileName', 'filename']) ?? '')
  return {
    id: d.id,
    // A API chama o campo de "statusProcessamento": PENDENTE | PROCESSADO | ERRO
    status: String(pick(d, ['statusProcessamento', 'status', 'estado']) ?? '').toUpperCase(),
    nome,
    criadoEm: pick(d, ['criadoEm', 'createdAt', 'enviadoEm', 'dataEnvio']) ?? null,
    questoes: (d.questoes ?? d.questions ?? []).map((q) => ({
      ...normalizeQuestion(q),
      documentoId: d.id,
      documentoNome: nome,
    })),
  }
}

/* ---------- Rotas (README do back-end) ---------- */

export const uploadDocument = async (file, onProgress) =>
  normalizeDocument(await apiUpload('/documents', file, onProgress))

export const listDocuments = async () => toList(await api('/documents')).map(normalizeDocument)

export const getDocument = async (id) => normalizeDocument(await api(`/documents/${id}`))

export const retryDocument = (id) => api(`/documents/${id}/retry`, { method: 'POST' })

// Banco de Questões ativo: só homologadas.
export const listBank = async () => toList(await api('/questions/bank')).map(normalizeQuestion)

// Fila de revisão: questões pendentes (nem homologadas, nem rejeitadas).
export const listReviewQueue = async () => toList(await api('/questions/review-queue')).map(normalizeQuestion)

export const approveQuestion = (id) => api(`/questions/${id}/approve`, { method: 'PATCH' })

export const rejectQuestion = (id, motivo) =>
  api(`/questions/${id}/reject`, { method: 'PATCH', body: { motivo } })

// PATCH /questions/:id: envia só o que mudou. Os nomes seguem o JSON da própria questão.
export async function saveQuestion(q) {
  const before = JSON.parse(q.snapshot)
  const body = {}

  if (q.enunciado !== before.enunciado) body.enunciado = q.enunciado
  if (q.apoio !== before.apoio) body.textoBase = q.apoio || null
  if (JSON.stringify(q.alternativas) !== JSON.stringify(before.alternativas)) body.alternativas = q.alternativas
  if (q.gabarito !== before.gabarito) body.gabaritoCorreto = LETTERS[q.gabarito] // "A".."E"
  if (q.explicacao !== before.explicacao) body.explicacao = q.explicacao || null

  if (Object.keys(body).length === 0) return
  await api(`/questions/${q.serverId}`, { method: 'PATCH', body })
}

/* ---------- Revisar depois: pendentes agrupadas por documento ---------- */

export async function listPendingByDocument() {
  const [queueRes, docsRes] = await Promise.allSettled([listReviewQueue(), listDocuments()])
  if (queueRes.status === 'rejected') throw queueRes.reason

  const queue = queueRes.value
  const docs = docsRes.status === 'fulfilled' ? docsRes.value : []
  const pendingIds = new Set(queue.map((q) => q.id))
  const placed = new Set()
  const groups = new Map() // id -> { id, nome, criadoEm, questoes }

  const add = (id, nome, criadoEm, q) => {
    if (!groups.has(id)) groups.set(id, { id, nome, criadoEm, questoes: [] })
    groups.get(id).questoes.push({ ...q, documentoId: id === 'sem-documento' ? null : id, documentoNome: nome })
    placed.add(q.id)
  }

  // 1) documentos da conta (trazem nome e data); fica só o que ainda está na fila
  for (const d of docs) {
    d.questoes.filter((q) => pendingIds.has(q.id)).forEach((q) => add(d.id, d.nome, d.criadoEm, q))
  }

  // 2) questões da fila que não vieram nos documentos
  for (const q of queue.filter((item) => !placed.has(item.id))) {
    add(q.documentoId ?? 'sem-documento', q.documentoNome, null, q)
  }

  return [...groups.values()].map((g) => ({ ...g, nome: g.nome || 'Documento sem nome' }))
}