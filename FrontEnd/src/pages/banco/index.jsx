import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, BookOpen, Calculator, ClipboardCheck, Dna, Info, Landmark, Loader2, Plus, RefreshCw, Search } from 'lucide-react'
import Sidebar from '../../components/sidebar'
import Select from '../../components/select'
import ThemeToggle from '../../components/themetoggle'
import QuestionModal from '../../components/questionmodal'
import avatar from '../../assets/avatar.png'
import { useExtracao } from '../../contexts/ExtracaoContext'
import { formatLabel, listBank } from '../../services/documents'
import { fileForQuestions } from '../../services/sessionFiles'
import './style.css'

const EMPTY = { disciplina: '', ano: '', dificuldade: '' }

// Ícone pela disciplina (padrão: livro).
function iconFor(disciplina) {
  const d = String(disciplina ?? '').toLowerCase()
  if (d.startsWith('mat')) return Calculator
  if (d.startsWith('ci')) return Dna
  if (d.startsWith('hist') || d.startsWith('geo')) return Landmark
  return BookOpen
}

// Opções dos filtros saem das próprias questões (a API define os valores).
const distinct = (list, key) =>
  [...new Set(list.map((q) => q[key]).filter(Boolean))].sort().map((v) => ({ value: v, label: formatLabel(v) }))

export default function Banco() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { load } = useExtracao()
  const [questoes, setQuestoes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [filters, setFilters] = useState(EMPTY)
  const [busca, setBusca] = useState('')
  const [selecionada, setSelecionada] = useState(null) // questão aberta no popup

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    listBank() // GET /api/v1/questions/bank: só questões homologadas
      .then((list) => alive && setQuestoes(list))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [reloadKey])

  // Vindo do menu lateral ("Revisar homologadas"): abre direto a revisão de todas as questões.
  useEffect(() => {
    if (params.get('revisar') !== '1' || loading) return
    setParams({}, { replace: true }) // limpa o parâmetro para não repetir ao voltar
    if (error) return
    if (questoes.length > 0) {
      setAviso('')
      load({ id: null, questoes }, fileForQuestions(questoes), 'banco', '/banco')
      navigate('/revisao', { state: { index: 0 } })
    } else {
      setAviso('Ainda não há questões homologadas para revisar. Aprove questões em "Revisar depois" ou no Extrator e elas aparecem aqui.')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, loading, error, questoes])

  const lista = useMemo(
    () =>
      questoes.filter((q) => {
        if (busca && !q.enunciado.toLowerCase().includes(busca.toLowerCase())) return false
        return Object.entries(filters).every(([k, v]) => !v || q[k] === v)
      }),
    [questoes, filters, busca],
  )

  const setFilter = (key) => (v) => setFilters((f) => ({ ...f, [key]: v }))

  function revisarTodas() {
    load({ id: null, questoes: lista }, fileForQuestions(lista), 'banco', '/banco')
    navigate('/revisao', { state: { index: 0 } })
  }

  return (
    <div className="layout">
      <Sidebar />
      <main className="layout__main">
        <ThemeToggle />
        <img src={avatar} alt="Perfil" className="avatar" />
        <h1 className="page-title">Banco de Questões</h1>

        <div className="banco">
          <aside className="banco__side">
            <div className="banco__panel">
              <Select label="Disciplina" value={filters.disciplina} onChange={setFilter('disciplina')} options={distinct(questoes, 'disciplina')} />
              <Select label="Ano escolar" value={filters.ano} onChange={setFilter('ano')} options={distinct(questoes, 'ano')} />
              <Select label="Dificuldade" value={filters.dificuldade} onChange={setFilter('dificuldade')} options={distinct(questoes, 'dificuldade')} />
              <button className="btn-blue" onClick={() => setFilters(EMPTY)}>Limpar</button>
            </div>
          </aside>

          <section className="banco__content">
            <div className="banco__bar">
              <p className="banco__count">
                {loading ? 'Carregando…' : `${lista.length} questões homologadas`}
              </p>
              <label className="banco__search">
                <Search size={18} />
                <input placeholder="Buscar no enunciado" value={busca} onChange={(e) => setBusca(e.target.value)} />
              </label>
              <button className="btn-outline banco__refresh" onClick={() => setReloadKey((k) => k + 1)}
                disabled={loading} aria-label="Atualizar lista">
                <RefreshCw size={18} />
              </button>
              <button className="btn-blue" onClick={() => navigate('/extrator')}>
                <Plus size={18} /> Adicionar questões
              </button>
            </div>

            {aviso && (
              <p className="banco__notice" role="status">
                <Info size={18} /> {aviso}
              </p>
            )}

            {!loading && !error && lista.length > 0 && (
              <div className="banco__review">
                <button className="btn-outline banco__review-btn" onClick={revisarTodas}>
                  <ClipboardCheck size={18} /> Revisar {lista.length === 1 ? 'a questão' : `as ${lista.length} questões`}
                </button>
              </div>
            )}

            {loading && (
              <p className="banco__state"><Loader2 size={20} className="banco__spin" /> Buscando questões…</p>
            )}

            {error && (
              <p className="banco__state banco__state--error" role="alert">
                <AlertCircle size={18} /> {error}
              </p>
            )}

            {!loading && !error && questoes.length === 0 && (
              <p className="banco__state">
                O banco ainda está vazio: só entram questões já aprovadas. Aprove as questões extraídas em "Revisar depois".
              </p>
            )}

            {!loading && !error && questoes.length > 0 && lista.length === 0 && (
              <p className="banco__state">Nenhuma questão com esses filtros.</p>
            )}

            <ul className="banco__grid">
              {lista.map((q) => {
                const Icon = iconFor(q.disciplina)
                return (
                  <li key={q.id}>
                    {/* Clicar na questão abre o popup com ela completa */}
                    <button className="card" onClick={() => setSelecionada(q)} aria-label="Abrir questão">
                      <span className="card__top">
                        <Icon size={26} className="card__icon" />
                        <span className="card__disc">{formatLabel(q.disciplina) || 'Questão'}</span>
                      </span>

                      <span className="card__text">{q.enunciado}</span>

                      <span className="card__chips">
                        {[q.ano, q.dificuldade, q.bncc].filter(Boolean).map((v) => (
                          <span key={v} className="card__chip">{formatLabel(v)}</span>
                        ))}
                      </span>

                      {(q.prova || q.documentoNome) && (
                        <span className="card__source">{q.prova || q.documentoNome}</span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      </main>

      {selecionada && <QuestionModal question={selecionada} onClose={() => setSelecionada(null)} />}
    </div>
  )
}