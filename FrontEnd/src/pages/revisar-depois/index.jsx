import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Calendar, ClipboardCheck, ExternalLink, Folder, Info, Loader2, RefreshCw } from 'lucide-react'
import Sidebar from '../../components/sidebar'
import ThemeToggle from '../../components/themetoggle'
import avatar from '../../assets/avatar.png'
import { useExtracao } from '../../contexts/ExtracaoContext'
import { formatLabel, listPendingByDocument } from '../../services/documents'
import { ensureFile, fileForQuestions } from '../../services/sessionFiles'
import './style.css'

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

function formatDateTime(value) {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export default function RevisarDepois() {
  const navigate = useNavigate()
  const { load } = useExtracao()
  const [params, setParams] = useSearchParams()
  const [grupos, setGrupos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const docId = params.get('doc')
  const aberto = grupos.find((g) => g.id === docId) ?? null
  const total = grupos.reduce((sum, g) => sum + g.questoes.length, 0)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    listPendingByDocument() // review-queue + documents, agrupados por documento
      .then((list) => alive && setGrupos(list))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [reloadKey])

  // A pasta aberta ficou sem pendências (ou não existe mais): volta para a lista de pastas.
  useEffect(() => {
    if (docId && !loading && !aberto) setParams({}, { replace: true })
  }, [docId, loading, aberto, setParams])

  // Abre a revisão só com as questões recebidas (uma ou todas as do documento).
  function revisar(grupo, questoes) {
    load(
      { id: grupo.id, questoes },
      fileForQuestions(questoes),
      'fila',
      `/revisar-depois?doc=${encodeURIComponent(grupo.id)}`,
    )
    navigate('/revisao', { state: { index: 0 } })
  }

  // Abre o PDF/imagem original em outra aba (se o servidor entregar o arquivo).
  async function verOriginal(grupo) {
    setNotice('')
    const win = window.open('', '_blank') // abre já, para o navegador não bloquear o popup
    try {
      const f = await ensureFile(grupo.id, grupo.nome)
      if (win) win.location.href = f.url
      else window.open(f.url, '_blank')
    } catch (err) {
      win?.close()
      setNotice(`Não foi possível abrir o documento original: ${err.message}`)
    }
  }

  return (
    <div className="layout">
      <Sidebar />
      <main className="layout__main">
        <ThemeToggle />
        <img src={avatar} alt="Perfil" className="avatar" />
        <h1 className="page-title">Revisar depois</h1>

        <div className="depois__bar">
          {aberto ? (
            <button className="depois__back" onClick={() => setParams({})}>
              <ArrowLeft size={18} /> Documentos
            </button>
          ) : null}
          <p className="depois__count">
            {loading
              ? 'Carregando…'
              : aberto
                ? `${aberto.nome} · ${plural(aberto.questoes.length, 'questão pendente', 'questões pendentes')}${formatDateTime(aberto.criadoEm) ? ` · enviado em ${formatDateTime(aberto.criadoEm)}` : ''}`
                : `${plural(grupos.length, 'documento', 'documentos')} · ${plural(total, 'questão pendente', 'questões pendentes')}`}
          </p>
          <button className="btn-outline depois__refresh" onClick={() => setReloadKey((k) => k + 1)}
            disabled={loading} aria-label="Atualizar lista">
            <RefreshCw size={18} />
          </button>
          {aberto && (
            <>
              <button className="btn-outline depois__original" onClick={() => verOriginal(aberto)}>
                <ExternalLink size={18} /> Ver documento original
              </button>
              <button className="btn-blue" onClick={() => revisar(aberto, aberto.questoes)}>
                <ClipboardCheck size={18} /> Revisar todas deste documento
              </button>
            </>
          )}
        </div>

        {notice && (
          <p className="depois__notice" role="status"><Info size={18} /> {notice}</p>
        )}

        {loading && <p className="depois__state"><Loader2 size={20} className="depois__spin" /> Buscando questões…</p>}

        {error && (
          <p className="depois__state depois__state--error" role="alert">
            <AlertCircle size={18} /> {error}
          </p>
        )}

        {!loading && !error && grupos.length === 0 && (
          <div className="depois__empty">
            <p>Nenhuma questão aguardando revisão.</p>
            <button className="btn-blue" onClick={() => navigate('/extrator')}>Extrair questões</button>
          </div>
        )}

        {/* Pastas: um documento por pasta */}
        {!loading && !error && !aberto && grupos.length > 0 && (
          <ul className="pastas">
            {grupos.map((g) => {
              const data = formatDateTime(g.criadoEm)
              return (
                <li key={g.id}>
                  <button className="pasta" onClick={() => setParams({ doc: g.id })}>
                    <Folder size={64} className="pasta__icon" />
                    <span className="pasta__nome" title={g.nome}>{g.nome}</span>
                    <span className="pasta__badge">{plural(g.questoes.length, 'questão pendente', 'questões pendentes')}</span>
                    <span className={`pasta__data ${data ? '' : 'is-empty'}`}>
                      <Calendar size={14} /> {data ? `Enviado em ${data}` : 'Data de envio não informada'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {/* Dentro da pasta: as questões do documento */}
        {!loading && !error && aberto && (
          <ul className="depois__list">
            {aberto.questoes.map((q, index) => (
              <li key={q.id} className="depois__item">
                <span className="resumo__num">{index + 1}</span>
                <div className="depois__body">
                  <p className="resumo__text">{q.enunciado}</p>
                  <div className="depois__chips">
                    {[q.disciplina, q.bncc, q.dificuldade].filter(Boolean).map((v) => (
                      <span key={v} className="depois__chip">{formatLabel(v)}</span>
                    ))}
                  </div>
                </div>
                {/* Revisa somente esta questão */}
                <button className="btn-blue" onClick={() => revisar(aberto, [q])}>Revisar</button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}