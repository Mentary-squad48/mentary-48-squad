import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Filter,
  HelpCircle,
  Loader2,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import Sidebar from '../../components/sidebar'
import Select from '../../components/select'
import ThemeToggle from '../../components/themetoggle'
import avatar from '../../assets/avatar.png'
import { getSimuladoAnalytics, listSimulados } from '../../services/analytics'
import { formatLabel } from '../../services/documents'
import './style.css'

// Referência pedagógica usada nas cores e no marcador das barras.
const META = 70
// Questão "divergente": turma abaixo da meta e um distrator atraiu pelo menos 25% das respostas.
const DISTRATOR_FORTE = 25

const STATUS_SIMULADO = { RASCUNHO: 'rascunho', VALIDADO: 'validado', PUBLICADO: 'publicado' }

const FAIXA_LABEL = {
  critica: 'Faixa Crítica (< 50%)',
  atencao: 'Em Atenção (50%–69%)',
  adequada: 'Adequado (≥ 70%)',
}

function getNivelStatus(valor, meta = META) {
  if (valor < 50) return 'bad'
  if (valor < meta) return 'warn'
  return 'ok'
}

const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','))

function maiorDistrator(q) {
  return q.distribuicao.filter((d) => !d.correta).sort((a, b) => b.pct - a.pct)[0] ?? null
}

export default function InteligenciaAvaliativa() {
  const [simulados, setSimulados] = useState([])
  const [simulado, setSimulado] = useState('')
  const [dados, setDados] = useState(null)
  const [loadingLista, setLoadingLista] = useState(true)
  const [loadingDados, setLoadingDados] = useState(false)
  const [error, setError] = useState('')

  const [disciplina, setDisciplina] = useState('todas')
  const [eixoGrafico, setEixoGrafico] = useState('bncc') // 'bncc' | 'saeb'
  const [itemSelecionado, setItemSelecionado] = useState(null)
  const [filtroFaixa, setFiltroFaixa] = useState('critica') // 'todas' | 'critica' | 'atencao' | 'adequada'
  const [buscaAluno, setBuscaAluno] = useState('')
  const [alunoModal, setAlunoModal] = useState(null)

  // 1) Lista de simulados da conta
  useEffect(() => {
    let alive = true
    listSimulados()
      .then((lista) => {
        if (!alive) return
        setSimulados(lista)
        const inicial = lista.find((s) => s.status === 'PUBLICADO') ?? lista[0]
        if (inicial) setSimulado(inicial.id)
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoadingLista(false))
    return () => { alive = false }
  }, [])

  // 2) Desempenho do simulado escolhido
  useEffect(() => {
    if (!simulado) return
    let alive = true
    setLoadingDados(true)
    setError('')
    setItemSelecionado(null)
    getSimuladoAnalytics(simulado)
      .then((d) => alive && setDados(d))
      .catch((err) => {
        if (!alive) return
        setDados(null)
        setError(err.message)
      })
      .finally(() => alive && setLoadingDados(false))
    return () => { alive = false }
  }, [simulado])

  const opcoesSimulados = useMemo(
    () => simulados.map((s) => ({
      value: s.id,
      label: `${s.titulo} (${STATUS_SIMULADO[s.status] ?? s.status.toLowerCase()})`,
    })),
    [simulados],
  )

  const opcoesDisciplinas = useMemo(() => {
    const set = new Set()
    for (const item of [...(dados?.habilidadesBncc ?? []), ...(dados?.descritoresSaeb ?? []), ...(dados?.questoes ?? [])]) {
      if (item.disciplina) set.add(item.disciplina)
    }
    return [
      { value: 'todas', label: 'Todas as disciplinas' },
      ...[...set].sort().map((d) => ({ value: d, label: formatLabel(d) })),
    ]
  }, [dados])

  const daDisciplina = (item) => disciplina === 'todas' || item.disciplina === disciplina

  const seriesGrafico = useMemo(() => {
    const base = (eixoGrafico === 'bncc' ? dados?.habilidadesBncc : dados?.descritoresSaeb) ?? []
    return base.filter((item) => item.acerto !== null && daDisciplina(item)).sort((a, b) => a.acerto - b.acerto)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados, eixoGrafico, disciplina])

  const questoesFiltradas = useMemo(() => {
    return (dados?.questoes ?? [])
      .filter((q) => q.respostas > 0 && q.taxaAcerto < META && daDisciplina(q))
      .filter((q) => (maiorDistrator(q)?.pct ?? 0) >= DISTRATOR_FORTE)
      .sort((a, b) => b.indiceDivergencia - a.indiceDivergencia)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados, disciplina])

  const alunos = useMemo(() => dados?.alunos ?? [], [dados])
  const alunosCriticosTotal = alunos.filter((a) => a.faixa === 'critica').length

  const alunosFiltrados = useMemo(() => {
    const busca = buscaAluno.trim().toLowerCase()
    return alunos.filter((aluno) => {
      const bateFaixa = filtroFaixa === 'todas' || aluno.faixa === filtroFaixa
      const bateBusca = !busca || aluno.identificador.toLowerCase().includes(busca)
      return bateFaixa && bateBusca
    })
  }, [alunos, filtroFaixa, buscaAluno])

  const habilidadeMaisCritica = seriesGrafico[0] ?? null
  const semRespostas = dados && dados.totalRespostas === 0
  const tituloSimulado = dados?.simulado?.titulo ?? ''

  return (
    <div className="layout">
      <Sidebar />

      <main className="layout__main">
        <ThemeToggle />
        <img src={avatar} alt="Perfil" className="avatar" />

        <header className="intel__header">
          <div>
            <span className="intel__eyebrow">
              <Sparkles size={14} /> Inteligência Avaliativa · HU19 / RF012
            </span>
            <h1 className="page-title page-title--top intel__title">
              Painel de Inteligência Avaliativa
            </h1>
            <p className="intel__subtitle">
              Diagnóstico coletivo e individual por Habilidades BNCC, Descritores SAEB e pontos de atenção pedagógica.
            </p>
          </div>
        </header>

        {/* Barra de filtros superiores */}
        <section className="intel__filters" aria-label="Filtros da avaliação">
          <div className="intel__filter-label">
            <Filter size={18} />
            <span>Contexto analítico</span>
          </div>
          <div className="intel__filter-controls">
            <Select
              label={loadingLista ? 'Carregando simulados…' : 'Selecione o simulado'}
              value={simulado}
              onChange={(v) => v && setSimulado(v)}
              options={opcoesSimulados}
              disabled={loadingLista || simulados.length === 0}
            />
            <Select
              label="Componente curricular"
              value={disciplina}
              onChange={(v) => {
                setDisciplina(v || 'todas')
                setItemSelecionado(null)
              }}
              options={opcoesDisciplinas}
              disabled={!dados}
            />
          </div>
        </section>

        {(loadingLista || loadingDados) && (
          <p className="intel__state">
            <Loader2 size={20} className="intel__spin" />
            {loadingLista ? 'Buscando simulados…' : 'Calculando desempenho…'}
          </p>
        )}

        {error && !loadingDados && (
          <p className="intel__state intel__state--error" role="alert">
            <AlertCircle size={18} /> {error}
          </p>
        )}

        {!loadingLista && !error && simulados.length === 0 && (
          <p className="intel__state">
            Nenhum simulado cadastrado ainda. Monte um simulado com questões homologadas para ver o painel.
          </p>
        )}

        {!loadingDados && semRespostas && (
          <p className="intel__state">
            O simulado “{tituloSimulado}” ainda não tem respostas de alunos registradas.
          </p>
        )}

        {!loadingDados && dados && !semRespostas && (
          <>
            {/* Cards de KPIs principais */}
            <section className="intel__kpis" aria-label="Indicadores gerais">
              <article className="intel-kpi">
                <div className="intel-kpi__top">
                  <span className="intel-kpi__label">Média Geral</span>
                  <span className="intel-kpi__icon intel-kpi__icon--blue">
                    <TrendingUp size={20} />
                  </span>
                </div>
                <div className="intel-kpi__value-row">
                  <strong className="intel-kpi__value">{fmt(dados.mediaGeral ?? 0)}%</strong>
                </div>
                <p className="intel-kpi__foot">
                  {dados.totalAlunos} {dados.totalAlunos === 1 ? 'aluno' : 'alunos'} · {dados.totalQuestoes}{' '}
                  {dados.totalQuestoes === 1 ? 'questão' : 'questões'}
                </p>
              </article>

              <article className="intel-kpi intel-kpi--alert">
                <div className="intel-kpi__top">
                  <span className="intel-kpi__label">Alunos em Faixa Crítica</span>
                  <span className="intel-kpi__icon intel-kpi__icon--bad">
                    <Users size={20} />
                  </span>
                </div>
                <div className="intel-kpi__value-row">
                  <strong className="intel-kpi__value">{alunosCriticosTotal}</strong>
                  <span className="intel-pill intel-pill--bad">Abaixo de 50%</span>
                </div>
                <p className="intel-kpi__foot">Prioridade para plano de recomposição</p>
              </article>

              <article className="intel-kpi">
                <div className="intel-kpi__top">
                  <span className="intel-kpi__label">Questões com Alta Divergência</span>
                  <span className="intel-kpi__icon intel-kpi__icon--warn">
                    <HelpCircle size={20} />
                  </span>
                </div>
                <div className="intel-kpi__value-row">
                  <strong className="intel-kpi__value">{questoesFiltradas.length}</strong>
                  <span className="intel-pill intel-pill--warn">Distratores críticos</span>
                </div>
                <p className="intel-kpi__foot">Distrator com ≥ {DISTRATOR_FORTE}% das respostas</p>
              </article>

              <article className="intel-kpi">
                <div className="intel-kpi__top">
                  <span className="intel-kpi__label">Maior Ponto de Atenção</span>
                  <span className="intel-kpi__icon intel-kpi__icon--blue">
                    <BookOpen size={20} />
                  </span>
                </div>
                <div className="intel-kpi__value-row">
                  <strong className="intel-kpi__value intel-kpi__value--code">
                    {habilidadeMaisCritica ? habilidadeMaisCritica.codigo : '—'}
                  </strong>
                  {habilidadeMaisCritica && (
                    <span className={`intel-pill intel-pill--${getNivelStatus(habilidadeMaisCritica.acerto)}`}>
                      {fmt(habilidadeMaisCritica.acerto)}% acerto
                    </span>
                  )}
                </div>
                <p className="intel-kpi__foot">
                  {habilidadeMaisCritica ? formatLabel(habilidadeMaisCritica.disciplina) || '—' : 'Sem dados no filtro'}
                </p>
              </article>
            </section>

            {/* Grade Analítica: Gráfico BNCC/SAEB + Questões com Divergência */}
            <div className="intel__grid">
              <section className="intel-panel" aria-labelledby="titulo-grafico-curriculo">
                <div className="intel-panel__header">
                  <div>
                    <h2 id="titulo-grafico-curriculo" className="intel-panel__title">
                      <BarChart3 size={20} /> Taxa de Acerto Curricular
                    </h2>
                    <p className="intel-panel__desc">
                      Clique em uma barra para ver a descrição e a distância até a referência de {META}%.
                    </p>
                  </div>

                  <div className="intel-tabs" role="tablist" aria-label="Alternar entre BNCC e SAEB">
                    {[
                      { id: 'bncc', label: 'Habilidades BNCC' },
                      { id: 'saeb', label: 'Descritores SAEB' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        role="tab"
                        aria-selected={eixoGrafico === tab.id}
                        className={`intel-tab ${eixoGrafico === tab.id ? 'is-active' : ''}`}
                        onClick={() => {
                          setEixoGrafico(tab.id)
                          setItemSelecionado(null)
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="intel-legend">
                  <span><i className="dot dot--bad" /> Crítico (&lt; 50%)</span>
                  <span><i className="dot dot--warn" /> Atenção (abaixo de {META}%)</span>
                  <span><i className="dot dot--ok" /> Adequado (≥ {META}%)</span>
                </div>

                <div className="intel-chart">
                  {seriesGrafico.length === 0 && (
                    <p className="intel-panel__empty">
                      Nenhuma questão deste simulado tem {eixoGrafico === 'bncc' ? 'habilidade BNCC' : 'descritor SAEB'} cadastrado
                      {disciplina !== 'todas' ? ' nesta disciplina' : ''}.
                    </p>
                  )}
                  {seriesGrafico.map((item) => {
                    const status = getNivelStatus(item.acerto)
                    const selecionado = itemSelecionado?.codigo === item.codigo
                    return (
                      <button
                        key={item.codigo}
                        type="button"
                        className={`intel-bar-row ${selecionado ? 'is-selected' : ''}`}
                        onClick={() => setItemSelecionado(selecionado ? null : item)}
                      >
                        <div className="intel-bar-row__meta">
                          <div className="intel-bar-row__head">
                            <span className="intel-code-chip">{item.codigo}</span>
                            <span className="intel-bar-row__disc">{formatLabel(item.disciplina)}</span>
                          </div>
                          {item.descricao && <span className="intel-bar-row__desc">{item.descricao}</span>}
                        </div>

                        <div className="intel-bar-track" aria-hidden="true">
                          <div className={`intel-bar-fill intel-bar-fill--${status}`} style={{ width: `${item.acerto}%` }} />
                          <span className="intel-bar-meta-marker" style={{ left: `${META}%` }} title={`Referência: ${META}%`} />
                        </div>

                        <div className="intel-bar-row__stats">
                          <strong className={`intel-pct intel-pct--${status}`}>{fmt(item.acerto)}%</strong>
                          <small>{item.questoes} {item.questoes === 1 ? 'questão' : 'questões'}</small>
                        </div>
                      </button>
                    )
                  })}
                </div>

                {itemSelecionado && (
                  <div className="intel-inspector" role="region" aria-label="Detalhes do item selecionado">
                    <div className="intel-inspector__top">
                      <strong>
                        {itemSelecionado.codigo}
                        {itemSelecionado.disciplina ? ` · ${formatLabel(itemSelecionado.disciplina)}` : ''}
                      </strong>
                      <button
                        type="button"
                        className="intel-icon-btn"
                        onClick={() => setItemSelecionado(null)}
                        aria-label="Fechar detalhe"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    {itemSelecionado.descricao && <p>{itemSelecionado.descricao}</p>}
                    <div className="intel-inspector__metrics">
                      <span>Acerto: <strong>{fmt(itemSelecionado.acerto)}%</strong></span>
                      <span>Respostas: <strong>{itemSelecionado.respostas}</strong></span>
                      <span>
                        Distância da referência:{' '}
                        <strong>
                          {META - itemSelecionado.acerto > 0
                            ? `-${fmt(Math.round((META - itemSelecionado.acerto) * 10) / 10)} p.p.`
                            : 'Referência atingida'}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}
              </section>

              {/* Questões com Maior Índice de Divergência */}
              <section className="intel-panel" aria-labelledby="titulo-divergencia">
                <div className="intel-panel__header">
                  <div>
                    <h2 id="titulo-divergencia" className="intel-panel__title">
                      <AlertTriangle size={20} className="text-warn" /> Maior Índice de Divergência
                    </h2>
                    <p className="intel-panel__desc">
                      Itens em que a turma se dividiu entre o gabarito e distratores específicos.
                    </p>
                  </div>
                </div>

                <div className="intel-divergence-list">
                  {questoesFiltradas.length === 0 && (
                    <p className="intel-panel__empty">Nenhuma questão com distrator crítico neste filtro.</p>
                  )}
                  {questoesFiltradas.map((q) => {
                    const distrator = maiorDistrator(q)
                    return (
                      <article key={q.id} className="intel-div-card">
                        <div className="intel-div-card__top">
                          <div className="intel-div-card__tags">
                            <span className="intel-q-num">Questão {q.numero}</span>
                            {q.bncc && <span className="card__chip">{q.bncc}</span>}
                            {q.saeb && <span className="card__chip">{q.saeb}</span>}
                          </div>
                          <span className="intel-pill intel-pill--bad">Divergência {q.indiceDivergencia}%</span>
                        </div>

                        <p className="intel-div-card__enunciado">{q.enunciado}</p>

                        <div className="intel-alts-bar" aria-label="Distribuição de respostas por alternativa">
                          {q.distribuicao.map((alt) => (
                            <div key={alt.letra} className="intel-alt-item">
                              <div className="intel-alt-item__head">
                                <span className={`intel-alt-letter ${alt.correta ? 'is-correct' : ''}`}>{alt.letra}</span>
                                <span>{fmt(alt.pct)}%</span>
                              </div>
                              <div className="intel-alt-track">
                                <div
                                  className={`intel-alt-fill ${alt.correta ? 'is-correct' : alt.pct >= 30 ? 'is-distractor' : ''}`}
                                  style={{ width: `${alt.pct}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        <p className="intel-div-card__note">
                          <strong>Ponto de atenção:</strong> {fmt(q.taxaAcerto)}% acertaram
                          {q.gabarito ? ` (gabarito ${q.gabarito})` : ''}; {fmt(distrator.pct)}% marcaram a alternativa{' '}
                          {distrator.letra}. {q.respostas} {q.respostas === 1 ? 'resposta' : 'respostas'}.
                        </p>
                      </article>
                    )
                  })}
                </div>
              </section>
            </div>

            {/* Seção Individual */}
            <section className="intel-panel intel__students" aria-labelledby="titulo-alunos">
              <div className="intel-panel__header">
                <div>
                  <h2 id="titulo-alunos" className="intel-panel__title">
                    <Users size={20} /> Desempenho Individual & Faixa Crítica
                  </h2>
                  <p className="intel-panel__desc">
                    Estudantes abaixo de 50% de aproveitamento e as habilidades em que erraram a maioria das questões.
                  </p>
                </div>

                <div className="intel-student-controls">
                  <div className="intel-pills-filter" role="group" aria-label="Filtrar por faixa de desempenho">
                    {[
                      { id: 'critica', label: `Faixa Crítica (${alunosCriticosTotal})` },
                      { id: 'atencao', label: 'Em Atenção' },
                      { id: 'adequada', label: 'Adequado' },
                      { id: 'todas', label: 'Todos' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`intel-filter-pill ${filtroFaixa === f.id ? 'is-active' : ''}`}
                        onClick={() => setFiltroFaixa(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <label className="banco__search intel-student-search">
                    <Search size={17} />
                    <input
                      type="text"
                      placeholder="Buscar aluno"
                      value={buscaAluno}
                      onChange={(e) => setBuscaAluno(e.target.value)}
                    />
                  </label>
                </div>
              </div>

              <div className="intel-table-wrap">
                <table className="intel-table">
                  <thead>
                    <tr>
                      <th>Estudante</th>
                      <th>Aproveitamento</th>
                      <th>Status Pedagógico</th>
                      <th>Habilidades / Descritores Críticos</th>
                      <th>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {alunosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="intel-table__empty">
                          Nenhum estudante encontrado para os filtros selecionados.
                        </td>
                      </tr>
                    ) : (
                      alunosFiltrados.map((aluno) => (
                        <tr key={aluno.identificador} className={aluno.faixa === 'critica' ? 'is-critical-row' : ''}>
                          <td>
                            <div className="intel-student-cell">
                              <strong>{aluno.identificador}</strong>
                            </div>
                          </td>
                          <td>
                            <div className="intel-score-cell">
                              <strong>{Math.round(aluno.nota)}%</strong>
                              <span>({aluno.acertos}/{aluno.total} acertos)</span>
                            </div>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                aluno.faixa === 'critica'
                                  ? 'badge--recusada'
                                  : aluno.faixa === 'atencao'
                                  ? 'badge--depois'
                                  : 'badge--aprovada'
                              }`}
                            >
                              {FAIXA_LABEL[aluno.faixa]}
                            </span>
                          </td>
                          <td>
                            {aluno.lacunas.length > 0 ? (
                              <div className="intel-lacunas">
                                {aluno.lacunas.map((cod) => (
                                  <span key={cod} className="intel-lacuna-tag">{cod}</span>
                                ))}
                              </div>
                            ) : (
                              <span className="intel-ok-text">
                                <CheckCircle2 size={15} /> Sem lacunas críticas
                              </span>
                            )}
                          </td>
                          <td>
                            <button type="button" className="intel-detail-btn" onClick={() => setAlunoModal(aluno)}>
                              Diagnosticar
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Modal de Diagnóstico Individual */}
      {alunoModal && (
        <div className="qmodal__overlay" onClick={() => setAlunoModal(null)}>
          <div
            className="qmodal"
            role="dialog"
            aria-modal="true"
            aria-label={`Diagnóstico de ${alunoModal.identificador}`}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="qmodal__header">
              <div>
                <h2>{alunoModal.identificador}</h2>
                <p>{tituloSimulado}</p>
              </div>
              <button type="button" className="qmodal__close" onClick={() => setAlunoModal(null)} aria-label="Fechar">
                <X size={22} />
              </button>
            </header>

            <div className="qmodal__body">
              <dl className="qmodal__details">
                <div>
                  <dt>Aproveitamento</dt>
                  <dd>{fmt(alunoModal.nota)}% ({alunoModal.acertos}/{alunoModal.total})</dd>
                </div>
                <div>
                  <dt>Classificação</dt>
                  <dd>{FAIXA_LABEL[alunoModal.faixa]}</dd>
                </div>
              </dl>

              <section>
                <h3>Habilidades e Descritores para Recomposição</h3>
                {alunoModal.lacunas.length > 0 ? (
                  <div className="intel-lacunas">
                    {alunoModal.lacunas.map((cod) => (
                      <span key={cod} className="intel-lacuna-tag">{cod}</span>
                    ))}
                  </div>
                ) : (
                  <p className="qmodal__text qmodal__text--soft">
                    O estudante acertou ao menos metade das questões de cada habilidade avaliada neste simulado.
                  </p>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
