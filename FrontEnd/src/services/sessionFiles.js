// Guarda, só nesta sessão do navegador, o arquivo original de cada documento enviado
// (a API ainda não tem uma rota para baixar o arquivo de volta).
const files = new Map() // documentoId -> { url, name }

export const rememberFile = (documentId, info) => {
  if (documentId && info) files.set(documentId, info)
}

export const recallFile = (documentId) => files.get(documentId) ?? null

// Se todas as questões são do mesmo documento, devolve o arquivo dele.
export function fileForQuestions(questoes) {
  const ids = new Set(questoes.map((q) => q.documentoId).filter(Boolean))
  return ids.size === 1 ? recallFile([...ids][0]) : null
}