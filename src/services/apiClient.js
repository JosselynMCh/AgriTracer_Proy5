import { getStoredToken } from './authService'

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

export function buildFilterQuery(filters = {}, extra = {}) {
  const params = new URLSearchParams()
  if (filters.campana) params.set('campana', filters.campana)
  if (filters.idPeriodo) params.set('id_periodo', filters.idPeriodo)
  if (filters.soloPico) params.set('pico', 'true')
  Object.entries(extra).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v))
  })
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

export async function apiFetch(path, options = {}) {
  const token = getStoredToken()
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  }

  let response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers })
  } catch {
    throw new Error(
      'No se pudo conectar con el servidor backend. Si estás en local ejecuta "npm run dev" en la terminal; si estás en Vercel/Render espera unos segundos e intenta de nuevo.'
    )
  }

  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.ok) {
    throw new Error(data.message || 'Error al comunicarse con la API.')
  }

  return data.data !== undefined ? data.data : data
}
