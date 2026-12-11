import { useRef, useState } from 'react'
import { UploadCloud, Upload, Camera } from 'lucide-react'

const EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg']
const MAX_SIZE = 25 * 1024 * 1024 

function Dropzone({ onFile, onError }) {
  const inputRef = useRef(null)
  const cameraRef = useRef(null)
  const [dragging, setDragging] = useState(false)

  function handle(fileList) {
    if (!fileList || fileList.length === 0) return
    if (fileList.length > 1) {
      onError('Envie apenas 1 arquivo por vez.')
      return
    }
    const file = fileList[0]
    const ext = file.name.split('.').pop().toLowerCase()
    const isImage = file.type.startsWith('image/')

    if (!isImage && !EXTENSIONS.includes(ext)) {
      onError(`"${file.name}": formato não suportado.`)
      return
    }
    if (file.size > MAX_SIZE) {
      onError(`"${file.name}": acima de 25 MB.`)
      return
    }
    onError('')
    onFile(file)
  }

  return (
    <div
      className={`dropzone ${dragging ? 'dropzone--active' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); handle(e.dataTransfer.files); }}
    >
      <UploadCloud size={72} strokeWidth={1.2} className="dropzone__icon" />
      <p className="dropzone__title">Escolha o arquivo ou arraste e solte</p>
      <p className="dropzone__hint">1 arquivo · PDF, PNG ou JPG até 25 MB</p>

      <div className="dropzone__actions">
        <button className="btn-blue dropzone__btn" onClick={() => inputRef.current.click()}>
          <Upload size={20} />
          Escolher arquivo
        </button>
        
        {/* AQUI ESTÁ A CLASSE MÁGICA: dropzone__btn--camera */}
        <button className="btn-outline dropzone__btn dropzone__btn--camera" onClick={() => cameraRef.current.click()}>
          <Camera size={20} />
          Tirar foto
        </button>
      </div>

      <input ref={inputRef} type="file" accept=".pdf,.png,.jpg,.jpeg" hidden onChange={(e) => { handle(e.target.files); e.target.value = ''; }} />
      
      {/* Input da câmera */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { handle(e.target.files); e.target.value = ''; }} />
    </div>
  )
}

export default Dropzone