import { api, apiFile, apiUpload } from './api'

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

// Data de envio do documento: tenta os nomes mais comuns e, se não achar, qualquer campo
// com cara de "criado/enviado/upload" cujo valor seja uma data.
const DATE_KEYS = ['criadoEm', 'createdAt', 'enviadoEm', 'dataEnvio', 'dataUpload', 'uploadedAt', 'dataCriacao', 'dataCadastro', 'created_at', 'criado_em']
let loggedNoDate = false

function findDate(d) {
  for (const k of DATE_KEYS) {
    if (d?.[k] && !Number.isNaN(Date.parse(d[k]))) return d[k]
  }
  for (const [k, v] of Object.entries(d ?? {})) {
    if (typeof v === 'string' && /(cria|create|envi|upload|cadastr)/i.test(k) && /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v))) {
      return v
    }
  }
  if (!loggedNoDate) {
    loggedNoDate = true
    console.debug('[documentos] a API não enviou a data do documento. Campos recebidos:', Object.keys(d ?? {}))
  }
  return null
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
  disciplina: q.disciplina,
  ano: q.ano,
  dificuldade: q.dificuldade,
  bncc: q.bncc,
  saeb: q.saeb,
})

export const snapshotOf = (q) => JSON.stringify(editable(q))
export const isDirty = (q) => snapshotOf(q) !== q.snapshot

/* ---------- Normalização ---------- */

export function normalizeQuestion(raw) {
  const meta = raw.metadata ?? {}
  const { textos, flagged } = parseAlternativas(pick(raw, ['alternativas', 'opcoes']))
  const gabarito =
    parseGabarito(pick(raw, ['gabaritoCorreto', 'gabarito', 'respostaCorreta', 'alternativaCorreta']), textos) ?? flagged

  // A API pode omitir "ehHomologada" em alguns selects (ex.: /questions/bank).
  // O campo "status" sempre chega — derivamos a homologação a partir dele.
  const statusUpper = String(raw.status ?? '').toUpperCase()
  const homologada =
    !!pick(raw, ['ehHomologada', 'homologada']) || statusUpper === 'HOMOLOGADA'
  const rejeitada = statusUpper.startsWith('REJEIT')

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
    metaRaw: meta, // metadata original: preservada ao salvar alterações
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
  // IMPORTANTE: A API do Mentary envia o objeto envelopado como { document: { ... } }.
  // Precisamos extrair dele para que o statusProcessamento e as questões apareçam.
  const d = raw?.data ?? raw?.documento ?? raw?.document ?? raw
  
  const nome = fixEncoding(pick(d, ['nomeArquivo', 'nomeOriginal', 'nome', 'titulo', 'fileName', 'filename']) ?? '')
  return {
    id: d.id,
    // A API chama o campo de "statusProcessamento": PENDENTE | PROCESSADO | ERRO
    status: String(pick(d, ['statusProcessamento', 'status', 'estado']) ?? '').toUpperCase(),
    nome,
    criadoEm: findDate(d),
    questoes: (d.questoes ?? d.questions ?? []).map((q) => ({
      ...normalizeQuestion(q),
      documentoId: d.id,
      documentoNome: nome,
    })),
  }
}

/* ---------- Rotas (README do back-end) ---------- */

export async function uploadDocument(file, onProgress) {
  const raw = await apiUpload('/documents', file, onProgress)
  const doc = normalizeDocument(raw ?? {})

  // O id é o que permite consultar o processamento; sem ele a tela ficaria esperando para sempre.
  if (!doc.id) {
    const d = raw?.data ?? raw?.documento ?? raw?.document ?? raw ?? {}
    doc.id = pick(d, ['documentoId', 'documentId', 'uuid']) ?? pick(raw ?? {}, ['documentoId', 'documentId'])
  }
  if (!doc.id) {
    console.error('[upload] resposta sem id do documento:', raw)
    const campos = Object.keys(raw ?? {}).join(', ') || 'nenhum'
    throw new Error(`A API aceitou o arquivo, mas não devolveu o id do documento (campos recebidos: ${campos}).`)
  }
  return doc
}

export const listDocuments = async () => toList(await api('/documents')).map(normalizeDocument)

export const getDocument = async (id) => normalizeDocument(await api(`/documents/${id}`))

// Arquivo original: a API devolve { url } (link temporário) ou o próprio arquivo.
export const getDocumentFile = (id) => apiFile(`/documents/${id}/file`)

export const retryDocument = (id) => api(`/documents/${id}/retry`, { method: 'POST' })

// Banco de Questões ativo: só homologadas.
export const listBank = async () =>
  toList(await api('/questions/bank')).map(normalizeQuestion).filter((q) => q.homologada)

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
  if (q.disciplina !== before.disciplina) body.componenteCurricular = q.disciplina || null
  if (q.saeb !== before.saeb) body.descritorSaeb = q.saeb || null

  // BNCC, ano e dificuldade ficam em "metadata": reenvia o objeto inteiro com os campos trocados.
  if (['bncc', 'ano', 'dificuldade', 'saeb'].some((k) => q[k] !== before[k])) {
    body.metadata = {
      ...q.metaRaw,
      bncc: q.bncc || null,
      habilidade_bncc: q.bncc || null,
      ano_escolar: q.ano || null,
      dificuldade: q.dificuldade || null,
      descritor: q.saeb || null,
    }
  }

  if (Object.keys(body).length === 0) return
  await api(`/questions/${q.serverId}`, { method: 'PATCH', body })
}

/* ---------- Revisar depois: pendentes agrupadas por documento ---------- */

export async function listPendingByDocument() {
  const [queueRes, docsRes] = await Promise.allSettled([listReviewQueue(), listDocuments()])
  if (queueRes.status === 'rejected') throw queueRes.reason

  // Só pendentes de verdade: homologadas e rejeitadas nunca entram em "Revisar depois".
  const queue = queueRes.value.filter((q) => q.status === 'pendente')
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

  const time = (g) => Date.parse(g.criadoEm ?? '') || 0
  return [...groups.values()]
    .map((g) => ({ ...g, nome: g.nome || 'Documento sem nome' }))
    .sort((a, b) => time(b) - time(a)) // mais recentes primeiro
}