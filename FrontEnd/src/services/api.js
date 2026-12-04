import { supabase } from './supabase'

const BASE_URL = `${import.meta.env.VITE_API_URL ?? 'http://localhost:3000'}/api/v1`

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function getToken() {
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}

// Tenta renovar a sessão. Se nem isso der, a sessão acabou de verdade: desloga.
async function refreshToken() {
  const { data, error } = await supabase.auth.refreshSession()
  if (error || !data.session) {
    await supabase.auth.signOut()
    return null
  }
  return data.session.access_token
}

const messageOf = (body, status) => body?.message ?? body?.error ?? `Erro ${status}`

function rejected(status, body) {
  if (status === 401) {
    console.error('[API] 401: a API recusou o token.', body)
    return new ApiError(`A API recusou o login (401): ${messageOf(body, status)}`, 401)
  }
  return new ApiError(messageOf(body, status), status)
}

const offline = () => new ApiError('Não foi possível conectar à API. Ela está rodando?', 0)

/* ---------- JSON ---------- */

async function send(path, { method = 'GET', body, signal }, token) {
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    })
    let data = null
    try { data = await res.json() } catch { /* 204 ou corpo vazio */ }
    return { status: res.status, data }
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw offline()
  }
}

export async function api(path, options = {}) {
  let r = await send(path, options, await getToken())

  if (r.status === 401) {
    const token = await refreshToken()
    if (!token) throw new ApiError('Sessão expirada. Entre novamente.', 401)
    r = await send(path, options, token)
  }

  if (r.status >= 200 && r.status < 300) return r.data
  throw rejected(r.status, r.data)
}

/* ---------- Upload multipart com progresso ---------- */

function xhrUpload(path, file, token, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('file', file) // campo esperado pela API: "file"

    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${BASE_URL}${path}`)
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onerror = () => reject(offline())
    xhr.onload = () => {
      let data = null
      try { data = JSON.parse(xhr.responseText) } catch { /* corpo vazio */ }
      resolve({ status: xhr.status, data })
    }
    xhr.send(form)
  })
}

export async function apiUpload(path, file, onProgress) {
  let r = await xhrUpload(path, file, await getToken(), onProgress)

  if (r.status === 401) {
    const token = await refreshToken()
    if (!token) throw new ApiError('Sessão expirada. Entre novamente.', 401)
    r = await xhrUpload(path, file, token, onProgress)
  }

  if (r.status >= 200 && r.status < 300) return r.data
  throw rejected(r.status, r.data)
}

// Busca um arquivo do servidor. Aceita as duas formas: JSON { url } (link temporário) ou o arquivo em si.
export async function apiFile(path) {
  async function send(token) {
    try {
      return await fetch(`${BASE_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    } catch {
      throw offline()
    }
  }

  let res = await send(await getToken())
  if (res.status === 401) {
    const token = await refreshToken()
    if (!token) throw new ApiError('Sessão expirada. Entre novamente.', 401)
    res = await send(token)
  }

  if (!res.ok) {
    let body = null
    try { body = await res.json() } catch { /* sem corpo JSON */ }
    throw rejected(res.status, body)
  }

  if ((res.headers.get('content-type') ?? '').includes('application/json')) {
    const data = await res.json()
    const url = data?.url ?? data?.signedUrl ?? data?.link
    if (!url) throw new ApiError('A API não devolveu o link do arquivo.', 500)
    return { url, remote: true }
  }
  return { url: URL.createObjectURL(await res.blob()), remote: false }
}