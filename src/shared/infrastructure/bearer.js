import { apiBase } from './api-config.js'
import axios from 'axios'
import { session, clearSession, sessionRevision, sessionSignal } from '../../iam/infrastructure/session.js'
const allowed = new URL(apiBase)

function rejectPreviousSession(config) {
  if (config?.sessionRevision !== undefined && config.sessionRevision !== sessionRevision()) {
    throw new axios.CanceledError('La sesión cambió durante la solicitud.')
  }
}

export function attachBearer(client) {
  client.interceptors.request.use(config => {
    const target = new URL(axios.getUri(config), apiBase + '/')
    const owned = target.origin === allowed.origin && (target.pathname === allowed.pathname || target.pathname.startsWith(allowed.pathname + '/'))
    config.headers.delete('Authorization')
    if (owned) {
      if (session.accessToken && session.expiresAt <= Date.now()) {
        clearSession()
        throw new axios.CanceledError('La sesión terminó.')
      }
      config.sessionRevision = sessionRevision()
      const signal = sessionSignal()
      config.signal = config.signal ? AbortSignal.any([config.signal, signal]) : signal
      if (target.pathname !== allowed.pathname + '/auth/login' && session.accessToken) {
        config.headers.set('Authorization', 'Bearer ' + session.accessToken)
      }
    }
    return config
  }, error => { throw error }, { synchronous: true })
  client.interceptors.response.use(response => {
    rejectPreviousSession(response.config)
    return response
  }, error => {
    rejectPreviousSession(error.config)
    if (error.response?.status === 401 && error.config?.headers?.has('Authorization') && session.user) clearSession()
    return Promise.reject(error)
  })
  return client
}
