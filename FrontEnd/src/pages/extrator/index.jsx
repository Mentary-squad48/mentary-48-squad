import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Sidebar from '../../components/sidebar'
import Dropzone from '../../components/dropzone'
import FileCard from '../../components/filecard'
import ThemeToggle from '../../components/themetoggle'
import { useExtracao } from '../../contexts/ExtracaoContext'
import { getDocument, retryDocument, uploadDocument } from '../../services/documents'
import { rememberFile } from '../../services/sessionFiles'
import avatar from '../../assets/avatar.png'
import './style.css'

const POLL_MS = 2000

function Extrator() {
  const navigate = useNavigate()
  const { load } = useExtracao()
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const attempt = useRef(0)

  useEffect(() => {
    if (file?.status !== 'processando' || !file.documentId) return
    let alive = true
    let polls = 0
    const startedAt = Date.now()

    async function check() {
      try {
        const doc = await getDocument(file.documentId)
        if (!alive) return
        polls += 1
        setError('')

        const secs = Math.round((Date.now() - startedAt) / 1000)
        console.debug(`[extrator] consulta ${polls}: status="${doc.status}" questões=${doc.questoes.length}`)

        // Se o status vier com um nome inesperado mas já houver questões, também libera.
        const pronto = doc.status === 'PROCESSADO' || (doc.status !== 'PENDENTE' && doc.status !== 'ERRO' && doc.questoes.length > 0)

        if (pronto) {
          setFile((f) => ({ ...f, status: 'pronto', doc, detail: '' }))
        } else if (doc.status === 'ERRO') {
          setFile((f) => ({ ...f, status: 'erro', error: 'A IA não conseguiu processar este documento.' }))
        } else if (!doc.status && polls >= 5) {
          setFile((f) => ({
            ...f,
            status: 'erro',
            error: 'A API não informou o status do documento (campo statusProcessamento). Veja o console do navegador.',
          }))
        } else if (secs > 60 && polls > 30) {
          // Segurança: se passar de 1 minuto e ainda não acabou, algo deu errado na API
          setFile((f) => ({ ...f, status: 'erro', error: 'O processamento demorou muito. Tente novamente mais tarde.' }))
        } else {
          setFile((f) => ({ ...f, detail: `Status no servidor: ${doc.status || 'processando'} · ${secs}s` }))
        }
      } catch (err) {
        if (!alive) return
        if (err.status === 401 || err.status === 404) {
          setFile((f) => ({ ...f, status: 'erro', error: err.message }))
        } else {
          setError(err.message)
        }
      }
    }

    check()
    const timer = setInterval(check, POLL_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [file?.status, file?.documentId])

  async function selectFile(selected) {
    const id = ++attempt.current
    const url = URL.createObjectURL(selected)

    setError('')
    setFile({ name: selected.name, size: selected.size, url, status: 'enviando', progress: 0 })

    try {
      const doc = await uploadDocument(selected, (progress) => {
        if (id === attempt.current) setFile((f) => f && { ...f, progress })
      })
      rememberFile(doc.id, { url, name: selected.name })
      if (id !== attempt.current) return
      setFile((f) => ({ ...f, documentId: doc.id, status: 'processando', detail: 'Documento enviado. Aguardando a IA…' }))
    } catch (err) {
      URL.revokeObjectURL(url)
      if (id !== attempt.current) return
      setFile(null)
      setError(err.message)
    }
  }

  function removeFile() {
    attempt.current++
    setFile(null)
    setError('')
  }

  async function retry() {
    setFile((f) => ({ ...f, status: 'processando', error: '', detail: 'Reprocessando…' }))
    try {
      await retryDocument(file.documentId)
    } catch (err) {
      setFile((f) => ({ ...f, status: 'erro', error: err.message }))
    }
  }

  function review() {
    load(file.doc, { url: file.url, name: file.name }, 'extracao')
    navigate('/revisao')
  }

  const total = file?.doc?.questoes.length ?? 0
  const ready = file?.status === 'pronto' && total > 0

  return (
    <div className="layout">
      <Sidebar />

      <main className="layout__main">
        <ThemeToggle />
        <img src={avatar} alt="Perfil" className="avatar" />
        <h1 className="page-title">Extrator de Questões</h1>

        <div className="extrator__body">
          <div className="extrator__left">
            <FileCard file={file} onRemove={removeFile} onRetry={retry} />
            {file?.status === 'pronto' && total === 0 && (
              <p className="extrator__error">Nenhuma questão foi encontrada neste documento.</p>
            )}
            <button className="btn-blue extrator__review" disabled={!ready} onClick={review}>
              {ready ? `Revisar ${total} ${total === 1 ? 'questão' : 'questões'}` : 'Revisar questões'}
            </button>
          </div>

          <div className="extrator__right">
            <Dropzone onFile={selectFile} onError={setError} />
            {error && <p className="extrator__error" role="alert">{error}</p>}
          </div>
        </div>
      </main>
    </div>
  )
}

export default Extrator