import { api } from './api'

// Simulados da conta (GET /simulados).
export async function listSimulados() {
  const data = await api('/simulados')
  return (data?.simulados ?? []).map((s) => ({
    id: s.id,
    titulo: s.titulo,
    disciplina: s.disciplina,
    status: s.status,
    dataPublicacao: s.dataPublicacao,
    totalQuestoes: s._count?.itens ?? 0,
  }))
}

// Desempenho agregado a partir das respostas dos alunos (GET /simulados/:id/analytics).
export async function getSimuladoAnalytics(id) {
  const data = await api(`/simulados/${id}/analytics`)
  return { simulado: data?.simulado ?? null, ...(data?.analytics ?? {}) }
}

// Habilidades BNCC para sugestão (GET /curriculum/bncc). Falha em silêncio: é só sugestão.
export async function listBnccSugestoes(componenteCurricular) {
  const params = new URLSearchParams({ pageSize: '100' })
  if (componenteCurricular) params.set('componenteCurricular', componenteCurricular)
  try {
    const data = await api(`/curriculum/bncc?${params}`)
    return (data?.habilidades ?? []).map((h) => ({ value: h.codigo, label: `${h.codigo} · ${h.descricao}` }))
  } catch {
    return []
  }
}
