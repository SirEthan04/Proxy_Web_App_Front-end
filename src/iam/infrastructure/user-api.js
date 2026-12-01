import { useAuthStore } from '../application/auth.js'
import { PERMISSIONS } from '../domain/permissions.js'
import { queryApi } from '../../shared/infrastructure/query-client.js'

export function getUsers() {
  useAuthStore().requirePermission(PERMISSIONS.USERS_READ)
  return queryApi.get('/users')
}

export function getUser(id) {
  useAuthStore().requirePermission(PERMISSIONS.USERS_READ)
  return queryApi.get('/users/' + encodeURIComponent(id))
}

export function getRoles() {
  useAuthStore().requirePermission(PERMISSIONS.USERS_READ)
  return queryApi.get('/roles')
}

export function getRole(id) {
  useAuthStore().requirePermission(PERMISSIONS.USERS_READ)
  return queryApi.get('/roles/' + encodeURIComponent(id))
}

export function createUser({ name, email, password, roleId }) {
  useAuthStore().requirePermission(PERMISSIONS.USERS_CREATE)
  return queryApi.post('/users', { name: name.trim(), email: email.trim(), password, roleId })
}

export function usersError(error) {
  const problem = error.response?.data
  switch (error.response?.status) {
    case 400:
      return Object.values(problem?.errors ?? {}).flat().filter(message => typeof message === 'string').join(' ')
        || problem?.title || 'Revisa los datos del usuario.'
    case 401: return 'La sesión terminó. Inicia sesión nuevamente.'
    case 403: return 'No tienes permisos para gestionar usuarios.'
    case 404: return 'No se encontró el usuario o rol solicitado.'
    case 409: return 'Ya existe un usuario con ese correo.'
    default:
      return !error.response && error.isAxiosError
        ? 'No se pudo conectar con el backend.'
        : 'No se pudo completar la operación de usuarios.'
  }
}
