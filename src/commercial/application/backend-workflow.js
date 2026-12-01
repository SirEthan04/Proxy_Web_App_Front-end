// Pure orchestration permits controlled write tests without touching MySQL.
export function commercialWorkflow({ api, resolveUser, checkSession, refresh }) {
  return {
    async create(kind, buildPayload) {
      await resolveUser()
      checkSession()
      const response = await api.createDocument(kind, buildPayload())
      if (response.data?.status !== 'Draft') throw new Error('El backend no devolvió un borrador válido. Consulta el historial antes de repetir.')
      return response.data
    },
    async confirm(kind, id) {
      await resolveUser()
      checkSession()
      const current = (await api.getDocument(kind, id)).data
      checkSession()
      if (current.status !== 'Draft') throw new Error('La operación ya no es un borrador. Actualiza el detalle.')
      const response = await api.confirmDocument(kind, id)
      checkSession()
      if (response.data?.status !== 'Confirmed') throw new Error('El backend no devolvió una confirmación válida. Consulta el documento antes de repetir.')
      // Confirmation is authoritative even if the subsequent refresh fails.
      let refreshError = null
      try { await refresh(kind) } catch (error) { refreshError = error }
      return { document: response.data, refreshError }
    }
  }
}
