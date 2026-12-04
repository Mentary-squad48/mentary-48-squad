import { getDocumentFile } from './documents'

// Arquivo original de cada documento, guardado só nesta sessão do navegador.
// Se não estiver aqui (ex.: página recarregada), é pedido à API, quando ela oferecer a rota.
const files = new Map() // documentoId -> { url, name, at, remote }
const unavailable = new Set() // documentos cujo arquivo a API não entregou
const LINK_TTL_MS = 8 * 60 * 1000 // links temporários expiram: busca de novo depois disso

export const rememberFile = (documentId, info) => {
  if (documentId && info) files.set(documentId, { ...info, at: Date.now(), remote: false })
}

export const recallFile = (documentId) => files.get(documentId) ?? null

// Se todas as questões são do mesmo documento, devolve o arquivo dele (só o que já está na sessão).
export function fileForQuestions(questoes) {
  const ids = new Set(questoes.map((q) => q.documentoId).filter(Boolean))
  return ids.size === 1 ? recallFile([...ids][0]) : null
}

// Devolve o arquivo da sessão ou pede o arquivo à API (GET /documents/:id/file).
export async function ensureFile(documentId, name) {
  const known = files.get(documentId)
  if (known && (!known.remote || Date.now() - known.at < LINK_TTL_MS)) return known
  if (unavailable.has(documentId)) throw new Error('o arquivo original não está disponível no servidor.')

  try {
    const { url, remote } = await getDocumentFile(documentId)
    const info = { url, name: name || 'documento.pdf', at: Date.now(), remote }
    files.set(documentId, info)
    return info
  } catch (err) {
    if (err.status === 404 || err.status === 405 || err.status === 501) {
      unavailable.add(documentId)
      throw new Error('o servidor ainda não oferece o arquivo original (rota GET /documents/:id/file).')
    }
    throw err
  }
}