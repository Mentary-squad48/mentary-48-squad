import { useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Check, X, AlertCircle, Save } from 'lucide-react'
import Sidebar from '../../components/sidebar'
import DocViewer from '../../components/docviewer'
import RejectModal from '../../components/rejectmodal'
import ThemeToggle from '../../components/themetoggle'
import avatar from '../../assets/avatar.png'
import { useExtracao } from '../../contexts/ExtracaoContext'
import { listBnccSugestoes } from '../../services/analytics'
import {
  approveQuestion,
  isDirty,
  listBank,
  rejectQuestion,
  saveQuestion,
  snapshotOf,
} from '../../services/documents'
import './style.css'

const LETTERS = ['A', 'B', 'C', 'D', 'E']
const HOME = { extracao: '/extrator', banco: '/banco', fila: '/revisar-depois' }
const TITLES = { extracao: 'Revisão da extração', banco: 'Revisão do banco', fila: 'Revisão pendente' }

// Sugestões (o campo aceita qualquer valor; nada aqui é obrigatório).
const DISCIPLINAS = ['Língua Portuguesa', 'Matemática', 'Ciências', 'História', 'Geografia', 'Inglês', 'Artes', 'Educação Física']
const ANOS = ['6º Ano', '7º Ano', '8º Ano', '9º Ano', '1ª Série', '2ª Série', '3ª Série']
const DIFICULDADES = ['Fácil', 'Médio', 'Difícil']

function Revisao() {
  const { state } = useLocation() // { index } opcional: abrir direto numa questão
  const navigate = useNavigate()
  const { questions, setQuestions, file, origem, returnTo } = useExtracao()
  const [current, setCurrent] = useState(state?.index ?? 0)
  const [errors, setErrors] = useState([])
  const [saved, setSaved] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bancoQuestoes, setBancoQuestoes] = useState([])
  const [bnccApi, setBnccApi] = useState([])
  const disciplinaAtual = questions[current]?.disciplina ?? ''

  // Sugestões reais: códigos já usados nas questões da conta + habilidades da BNCC API.
  useEffect(() => {
    listBank().then(setBancoQuestoes).catch(() => {})
  }, [])

  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => {
      listBnccSugestoes(disciplinaAtual).then((lista) => alive && setBnccApi(lista))
    }, 400)
    return () => { alive = false; clearTimeout(timer) }
  }, [disciplinaAtual])

  const sugestoes = useMemo(() => {
    const bncc = new Map(bnccApi.map((b) => [b.value, b.label]))
    const saeb = new Set()
    for (const item of [...bancoQuestoes, ...questions]) {
      if (item.bncc && !bncc.has(item.bncc)) bncc.set(item.bncc, item.bncc)
      if (item.saeb) saeb.add(item.saeb)
    }
    return {
      bncc: [...bncc].map(([value, label]) => ({ value, label })),
      saeb: [...saeb].sort(),
    }
  }, [bancoQuestoes, questions, bnccApi])

  const home = returnTo ?? HOME[origem] ?? '/extrator'
  const q = questions[current]
  const reviewed = questions.filter((item) => item.status !== 'pendente').length
  const single = questions.length === 1

  if (!q) return <Navigate to={home} replace /> // nada em memória

  const dirty = isDirty(q)

  function update(patch) {
    setQuestions((prev) => prev.map((item, i) => (i === current ? { ...item, ...patch } : item)))
  }

  // Qualquer edição do usuário passa por aqui.
  function edit(patch) {
    setSaved(false)
    update(patch)
  }

  function editAlternativa(index, value) {
    edit({ alternativas: q.alternativas.map((a, i) => (i === index ? value : a)) })
  }

  function goTo(index) {
    setCurrent(index)
    setErrors([])
    setSaved(false)
  }

  function next() {
    if (current < questions.length - 1) goTo(current + 1)
    else if (single) navigate(home) // revisão de uma única questão: volta direto
    else navigate('/resumo') // fim da revisão
  }

  function validate() {
    const list = []
    if (!q.enunciado.trim()) list.push('Preencha o enunciado.')
    if (q.alternativas.some((a) => !a.trim())) list.push('Preencha todas as alternativas.')
    if (q.gabarito === null || q.gabarito === undefined) list.push('Marque a alternativa correta (gabarito).')
    return list // disciplina, BNCC e SAEB não são obrigatórios
  }

  // Salva as alterações sem aprovar.
  async function save() {
    const list = validate()
    setErrors(list)
    if (list.length) return

    setBusy(true)
    try {
      await saveQuestion(q) // PATCH /questions/:id (só o que mudou)
      update({ snapshot: snapshotOf(q) })
      setSaved(true)
    } catch (err) {
      setErrors([err.message])
    } finally {
      setBusy(false)
    }
  }

  async function approve() {
    const list = validate()
    setErrors(list)
    if (list.length) return

    setBusy(true)
    try {
      if (q.serverId) {
        if (dirty) await saveQuestion(q) // grava as edições antes de homologar
        if (!q.homologada) await approveQuestion(q.serverId) // PATCH /questions/:id/approve
      }
      update({ status: 'aprovada', homologada: true, snapshot: snapshotOf(q) })
      next()
    } catch (err) {
      setErrors([err.message])
    } finally {
      setBusy(false)
    }
  }

  function later() {
    update({ status: 'depois' }) // continua pendente no servidor
    next()
  }

  async function reject(motivo) {
    setBusy(true)
    try {
      if (q.serverId) await rejectQuestion(q.serverId, motivo) // PATCH /questions/:id/reject
      update({ status: 'recusada', motivo })
      setRejecting(false)
      next()
    } catch (err) {
      setRejecting(false)
      setErrors([err.message])
    } finally {
      setBusy(false)
    }
  }

  const dificuldades = DIFICULDADES.includes(q.dificuldade) || !q.dificuldade ? DIFICULDADES : [...DIFICULDADES, q.dificuldade]

  return (
    <div className="layout">
      <Sidebar compact />

      <main className="layout__main">
        <ThemeToggle />
        <img src={avatar} alt="Perfil" className="avatar" />
        <h1 className="page-title page-title--top">{TITLES[origem] ?? TITLES.extracao}</h1>

        <nav className="stepper" aria-label="Questões">
          {questions.map((item, i) => (
            <button
              key={item.id}
              className={`step step--${item.status} ${i === current ? 'step--current' : ''}`}
              aria-current={i === current ? 'step' : undefined}
              onClick={() => goTo(i)}
            >
              {i + 1}
            </button>
          ))}
          <span className="stepper__info">
            {single ? 'Questão única' : `Questão ${current + 1} de ${questions.length} · ${reviewed} revisadas`}
          </span>
          {!single && (
            <button className="btn-outline stepper__summary" onClick={() => navigate('/resumo')}>
              Ver resumo
            </button>
          )}
        </nav>

        <div className="revisao__split">
          {/* Esquerda: documento original (disponível para arquivos enviados nesta sessão) */}
          <DocViewer
            url={file?.url}
            name={file?.name}
            emptyText="O documento original não está disponível para esta questão."
          />

          {/* Direita: questão editável */}
          <section className="revisao__form">
            {q.status === 'recusada' && <p className="notice">Recusada. Motivo: {q.motivo}</p>}
            {q.homologada && q.status === 'aprovada' && (
              <p className="notice notice--info">Esta questão já está homologada.</p>
            )}

            <div className="field">
              <label htmlFor="apoio">Texto de apoio (opcional)</label>
              <textarea
                id="apoio"
                rows={4}
                value={q.apoio}
                onChange={(e) => edit({ apoio: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="enunciado">Enunciado</label>
              <textarea
                id="enunciado"
                rows={4}
                value={q.enunciado}
                onChange={(e) => edit({ enunciado: e.target.value })}
              />
            </div>

            <fieldset className="field">
              <legend>Alternativas (marque a correta)</legend>
              {q.alternativas.map((alt, i) => (
                <div key={i} className={`alt ${q.gabarito === i ? 'alt--correct' : ''}`}>
                  <span className="alt__letter">{LETTERS[i]}</span>
                  <textarea
                    rows={2}
                    value={alt}
                    aria-label={`Alternativa ${LETTERS[i]}`}
                    onChange={(e) => editAlternativa(i, e.target.value)}
                  />
                  <input
                    type="radio"
                    name="gabarito"
                    checked={q.gabarito === i}
                    onChange={() => edit({ gabarito: i })}
                    aria-label={`Gabarito: alternativa ${LETTERS[i]}`}
                  />
                </div>
              ))}
            </fieldset>

            <div className="field">
              <label htmlFor="explicacao">Explicação (opcional)</label>
              <textarea
                id="explicacao"
                rows={3}
                value={q.explicacao}
                onChange={(e) => edit({ explicacao: e.target.value })}
              />
            </div>

            <div className="meta">
              <h2>Metadados curriculares</h2>
              <div className="meta-grid">
                <div className="field">
                  <label htmlFor="disciplina">Disciplina</label>
                  <input id="disciplina" list="dl-disciplina" value={q.disciplina}
                    onChange={(e) => edit({ disciplina: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="ano">Ano escolar</label>
                  <input id="ano" list="dl-ano" value={q.ano}
                    onChange={(e) => edit({ ano: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="dificuldade">Nível de dificuldade</label>
                  <select id="dificuldade" value={q.dificuldade} onChange={(e) => edit({ dificuldade: e.target.value })}>
                    <option value="">Selecione</option>
                    {dificuldades.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="bncc">Habilidade BNCC (opcional)</label>
                  <input id="bncc" list="dl-bncc" value={q.bncc} placeholder="Ex.: EF09HI01"
                    onChange={(e) => edit({ bncc: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="saeb">Descritor SAEB (opcional)</label>
                  <input id="saeb" list="dl-saeb" value={q.saeb} placeholder="Ex.: D12"
                    onChange={(e) => edit({ saeb: e.target.value })} />
                </div>
                {q.paginas.length > 0 && (
                  <div className="field">
                    <label>Página no documento</label>
                    <p className="meta-static">{q.paginas.join(', ')}</p>
                  </div>
                )}
              </div>

              <datalist id="dl-disciplina">{DISCIPLINAS.map((d) => <option key={d} value={d} />)}</datalist>
              <datalist id="dl-ano">{ANOS.map((a) => <option key={a} value={a} />)}</datalist>
              <datalist id="dl-bncc">{sugestoes.bncc.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}</datalist>
              <datalist id="dl-saeb">{sugestoes.saeb.map((s) => <option key={s} value={s} />)}</datalist>
            </div>

            {errors.length > 0 && (
              <ul className="errors" role="alert">
                {errors.map((e) => (
                  <li key={e}><AlertCircle size={16} /> {e}</li>
                ))}
              </ul>
            )}

            <footer className="revisao__actions">
              {saved && <span className="saved-hint"><Check size={16} /> Alterações salvas</span>}
              {dirty && !saved && <span className="dirty-hint">Alterações não salvas</span>}

              <button className="action action--later" onClick={later} disabled={busy}>Revisar depois</button>
              <button className="action action--refuse" onClick={() => setRejecting(true)} disabled={busy}>
                Rejeitar <X size={20} />
              </button>
              {dirty && (
                <button className="action action--save" onClick={save} disabled={busy}>
                  Salvar <Save size={18} />
                </button>
              )}
              <button className="action action--approve" onClick={approve} disabled={busy}>
                {busy ? 'Aguarde…' : 'Aprovar'} <Check size={20} />
              </button>
            </footer>
          </section>
        </div>
      </main>

      {rejecting && <RejectModal onCancel={() => setRejecting(false)} onConfirm={reject} />}
    </div>
  )
}

export default Revisao