import { useEffect, useRef, useState } from 'react'
import { Camera, Check, ImageIcon, RotateCcw, X } from 'lucide-react'
import { photoName } from '../services/image'
import './photocapture.css'

function formatSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// Fecha com a tecla Esc.
function useEscape(onClose) {
  const ref = useRef(onClose)
  ref.current = onClose
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && ref.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/* ---------- Conferir a foto antes de enviar ---------- */
export function PhotoPreview({ file, onUse, onRetake, onClose }) {
  const [url, setUrl] = useState('')
  useEscape(onClose)

  useEffect(() => {
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  return (
    <div className="pcap__overlay" onClick={onClose}>
      <div className="pcap" role="dialog" aria-modal="true" aria-label="Conferir foto" onClick={(e) => e.stopPropagation()}>
        <header className="pcap__header">
          <h2>Conferir foto</h2>
          <button className="pcap__close" onClick={onClose} aria-label="Cancelar"><X size={20} /></button>
        </header>

        <p className="pcap__tip">O texto está nítido e a folha aparece inteira? Se não, tire outra.</p>

        <div className="pcap__frame">{url && <img src={url} alt="Foto da prova" />}</div>
        <p className="pcap__meta">{formatSize(file.size)}</p>

        <div className="pcap__actions">
          <button className="btn-outline pcap__btn" onClick={onRetake}><RotateCcw size={18} /> Refazer</button>
          <button className="btn-blue pcap__btn" onClick={onUse}><Check size={18} /> Usar esta foto</button>
        </div>
      </div>
    </div>
  )
}

/* ---------- Câmera do computador (webcam) ---------- */
// No celular o botão abre o app da câmera do aparelho; isto é só para o computador.
export function WebcamModal({ onCapture, onClose, onPickFile }) {
  const videoRef = useRef(null)
  const [problem, setProblem] = useState('')
  const [ready, setReady] = useState(false)
  useEscape(onClose)

  useEffect(() => {
    let alive = true
    let stream

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop())
        stream = s
        videoRef.current.srcObject = s
        return videoRef.current.play?.()
      })
      .then(() => alive && setReady(true))
      .catch((err) => {
        if (!alive) return
        setProblem(
          err?.name === 'NotAllowedError'
            ? 'Permita o uso da câmera nas configurações do navegador e tente de novo.'
            : err?.name === 'NotFoundError'
              ? 'Nenhuma câmera foi encontrada neste computador.'
              : 'Não foi possível abrir a câmera.',
        )
      })

    return () => {
      alive = false
      stream?.getTracks().forEach((t) => t.stop()) // desliga a câmera ao fechar
    }
  }, [])

  function capture() {
    const video = videoRef.current
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    canvas.toBlob(
      (blob) => blob && onCapture(new File([blob], photoName(), { type: 'image/jpeg' })),
      'image/jpeg',
      0.92,
    )
  }

  return (
    <div className="pcap__overlay" onClick={onClose}>
      <div className="pcap" role="dialog" aria-modal="true" aria-label="Tirar foto" onClick={(e) => e.stopPropagation()}>
        <header className="pcap__header">
          <h2>Tirar foto</h2>
          <button className="pcap__close" onClick={onClose} aria-label="Fechar"><X size={20} /></button>
        </header>

        {problem ? (
          <p className="pcap__problem" role="alert">{problem}</p>
        ) : (
          <div className="pcap__frame pcap__frame--video">
            <video ref={videoRef} playsInline muted autoPlay />
          </div>
        )}

        <div className="pcap__actions">
          <button className="btn-outline pcap__btn" onClick={onPickFile}><ImageIcon size={18} /> Escolher imagem</button>
          {!problem && (
            <button className="btn-blue pcap__btn" onClick={capture} disabled={!ready}><Camera size={18} /> Tirar foto</button>
          )}
        </div>
      </div>
    </div>
  )
}