import { useEffect, useRef, useState } from 'react'
import { Camera, Upload, UploadCloud } from 'lucide-react'
import { PhotoPreview, WebcamModal } from './photocapture'
import { photoName, prepareImage } from '../services/image'
import './dropzone.css'

const EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg'] // formatos aceitos pela API
const MAX_SIZE = 25 * 1024 * 1024 // 25 MB (limite da API)

// Celular/tablet: o ponteiro principal é o dedo.
function useIsTouch() {
  const query = '(pointer: coarse)'
  const [touch, setTouch] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = (e) => setTouch(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return touch
}

function Dropzone({ onFile, onError }) {
  const fileRef = useRef(null)
  const cameraRef = useRef(null)
  const touch = useIsTouch()
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false) // preparando a foto
  const [preview, setPreview] = useState(null) // foto aguardando conferência
  const [webcam, setWebcam] = useState(false)

  // Arquivo escolhido no seletor ou arrastado: valida e envia para a tela.
  async function handle(fileList) {
    if (!fileList || fileList.length === 0) return
    if (fileList.length > 1) return onError('Envie apenas 1 arquivo por vez.')

    const file = fileList[0]
    const ext = file.name.split('.').pop().toLowerCase()
    if (!EXTENSIONS.includes(ext)) return onError(`"${file.name}": formato não suportado.`)
    if (file.size > MAX_SIZE) return onError(`"${file.name}": acima de 25 MB.`)

    onError('')
    if (file.type.startsWith('image/')) {
      setBusy(true)
      try {
        onFile(await prepareImage(file)) // fotos grandes são reduzidas antes do envio
      } catch (err) {
        onError(err.message)
      } finally {
        setBusy(false)
      }
    } else {
      onFile(file)
    }
  }

  // Foto vinda da câmera (do celular ou da webcam): prepara e mostra para conferir.
  async function handlePhoto(file) {
    if (!file) return
    if (!file.type.startsWith('image/')) return onError('Escolha uma imagem.')

    onError('')
    setWebcam(false)
    setBusy(true)
    try {
      setPreview(await prepareImage(file, { name: photoName() }))
    } catch (err) {
      onError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Celular: abre direto o app da câmera. Computador com webcam: abre a câmera na tela.
  function openCamera() {
    onError('')
    if (!touch && navigator.mediaDevices?.getUserMedia) setWebcam(true)
    else cameraRef.current?.click()
  }

  function usePhoto() {
    onFile(preview)
    setPreview(null)
  }

  function retake() {
    setPreview(null)
    openCamera()
  }

  // No celular a câmera é a ação principal; no computador, escolher o arquivo.
  const cameraClass = touch ? 'btn-blue' : 'btn-outline'
  const fileClass = touch ? 'btn-outline' : 'btn-blue'

  return (
    <div
      className={`dropzone dz ${dragging ? 'dropzone--active' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        handle(e.dataTransfer.files)
      }}
    >
      <UploadCloud size={touch ? 56 : 72} strokeWidth={1.2} className="dropzone__icon" />
      <p className="dropzone__title">{touch ? 'Envie a prova' : 'Escolha o arquivo ou arraste e solte'}</p>
      <p className="dropzone__hint">PDF, PNG ou JPG · até 25 MB</p>

      <div className="dz__actions">
        <button className={`${cameraClass} dz__btn dz__btn--camera`} onClick={openCamera} disabled={busy}>
          <Camera size={20} /> Tirar foto
        </button>
        <button className={`${fileClass} dz__btn`} onClick={() => fileRef.current?.click()} disabled={busy}>
          <Upload size={20} /> {touch ? 'Escolher da galeria ou arquivos' : 'Escolher arquivo'}
        </button>
      </div>

      {busy && <p className="dz__busy" role="status">Preparando a foto…</p>}
      {touch && !busy && <p className="dz__tip">Dica: boa iluminação, folha inteira no quadro e texto nítido.</p>}

      {/* Seletor comum (PDF e imagens) */}
      <input
        ref={fileRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg"
        hidden
        onChange={(e) => {
          handle(e.target.files)
          e.target.value = '' // permite escolher o mesmo arquivo de novo
        }}
      />

      {/* Câmera nativa do celular (no computador, abre o seletor de imagens) */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          handlePhoto(file)
        }}
      />

      {webcam && (
        <WebcamModal
          onCapture={handlePhoto}
          onClose={() => setWebcam(false)}
          onPickFile={() => {
            setWebcam(false)
            cameraRef.current?.click()
          }}
        />
      )}

      {preview && <PhotoPreview file={preview} onUse={usePhoto} onRetake={retake} onClose={() => setPreview(null)} />}
    </div>
  )
}

export default Dropzone