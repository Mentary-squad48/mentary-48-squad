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
  const [selectedBlob, setSelectedBlob] = useState(null) // Guarda o arquivo temporariamente
  const [error, setError] = useState('')
  const attempt = useRef(0)

  // Lógica de Polling (Verificar processamento)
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
        const pronto = doc.status === 'PROCESSADO' || (doc.status !== 'PENDENTE' && doc.status !== 'ERRO' && doc.questoes.length > 0)

        if (pronto) {
          setFile((f) => ({ ...f, status: 'pronto', doc, detail: '' }))
        } else if (doc.status === 'ERRO') {
          setFile((f) => ({ ...f, status: 'erro', error: 'A IA não conseguiu processar este documento.' }))
        } else if (!doc.status && polls >= 5) {
          setFile((f) => ({ ...f, status: 'erro', error: 'A API não informou o status do documento.' }))
        } else {
          // O servidor continua tentando sozinho (ex.: IA sobrecarregada) e marca ERRO se desistir:
          // enquanto ele disser PENDENTE, seguimos aguardando em vez de declarar falha.
          const aviso = secs > 60 ? ' · a IA está demorando, o servidor segue tentando' : ''
          setFile((f) => ({ ...f, detail: `Status no servidor: ${doc.status || 'processando'} · ${secs}s${aviso}` }))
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

  // Apenas SELECIONA o arquivo (Não envia para o servidor)
  function selectFile(selected) {
    attempt.current++
    const url = URL.createObjectURL(selected)
    setError('')
    setSelectedBlob(selected)
    setFile({
      name: selected.name,
      size: selected.size,
      url,
      status: 'pendente',
      detail: 'Arquivo pronto. Clique em Iniciar para extrair.',
    })
  }

  // Chamado quando o usuário clica no botão "Iniciar Extração"
  async function startExtraction() {
    if (!selectedBlob) return
    const id = attempt.current

    setError('')
    setFile((f) => ({ ...f, status: 'enviando', progress: 0 }))

    try {
      const doc = await uploadDocument(selectedBlob, (progress) => {
        if (id === attempt.current) setFile((f) => f && { ...f, progress })
      })

      rememberFile(doc.id, { url: file.url, name: selectedBlob.name })

      if (id !== attempt.current) return
      setFile((f) => ({ ...f, documentId: doc.id, status: 'processando', detail: 'Documento enviado. Aguardando a IA…' }))
      setSelectedBlob(null) // Limpa o arquivo temporário, pois já foi enviado
    } catch (err) {
      if (id !== attempt.current) return
      // Volta para "pronto para enviar" e mostra o motivo (antes o erro ficava escondido)
      setFile((f) => ({ ...f, status: 'pendente', detail: 'Não foi possível enviar. Toque em Iniciar Extração para tentar de novo.' }))
      setError(err.message)
    }
  }

  function removeFile() {
    attempt.current++
    setFile(null)
    setSelectedBlob(null)
    setError('')
  }

  async function retry() {
    setFile((f) => ({ ...f, status: 'processando', error: '', detail: 'Reprocessando…' }))
    try {
      // Só pede reprocessamento se o servidor de fato marcou falha; senão, apenas volta a acompanhar.
      const doc = await getDocument(file.documentId)
      if (doc.status === 'ERRO') await retryDocument(file.documentId)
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
  const isPending = file?.status === 'pendente'
  const isProcessing = file?.status === 'enviando' || file?.status === 'processando'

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

            {/* Botão para iniciar o envio manual */}
            {isPending && (
              <button className="btn-blue extrator__review" onClick={startExtraction}>
                Iniciar Extração
              </button>
            )}

            {/* Botão de Revisão normal */}
            {!isPending && (
              <button className="btn-blue extrator__review" disabled={!ready || isProcessing} onClick={review}>
                {isProcessing ? 'Aguarde...' : ready ? `Revisar ${total} ${total === 1 ? 'questão' : 'questões'}` : 'Revisar questões'}
              </button>
            )}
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