// Prepara fotos tiradas no celular: corrige a rotação, reduz o tamanho (fotos de câmera têm 4–12 MB)
// e converte para JPEG. O texto continua legível para o OCR, mas o envio fica bem mais rápido.
const MAX_SIDE = 2600 // maior lado em pixels (uma folha A4 fica com ~220 dpi)
const QUALITY = 0.9
const KEEP_AS_IS_BYTES = 1.5 * 1024 * 1024

export function photoName() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `foto-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.jpg`
}

async function decode(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' }) // respeita a rotação da câmera
    } catch {
      /* tenta o outro caminho */
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Não foi possível ler a imagem. Tente tirar a foto de novo.'))
    }
    img.src = url
  })
}

// Devolve um File JPEG pronto para enviar. Imagens pequenas já em JPEG passam sem mudança.
export async function prepareImage(file, { name } = {}) {
  const isJpeg = file.type === 'image/jpeg'
  if (isJpeg && file.size <= KEEP_AS_IS_BYTES && !name) return file

  const img = await decode(file)
  const width = img.naturalWidth ?? img.width
  const height = img.naturalHeight ?? img.height
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // PNG com fundo transparente vira fundo branco
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close?.()

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
  if (!blob) throw new Error('Não foi possível preparar a foto. Tente de novo.')

  // Se a "otimização" ficou maior que o original em JPEG, mantém o original.
  if (isJpeg && blob.size >= file.size && !name) return file

  const finalName = name ?? file.name.replace(/\.[^.]+$/, '') + '.jpg'
  return new File([blob], finalName, { type: 'image/jpeg' })
}