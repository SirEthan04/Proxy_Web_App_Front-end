import { defineStore } from 'pinia'
import { useAuthStore } from '../../iam/application/auth.js'
import { PERMISSIONS } from '../../iam/domain/permissions.js'
import { useProductsStore } from '../../inventory/application/inventory.js'
import * as api from '../infrastructure/real-commercial-api.js'
import { adaptDocument, createPayload } from '../domain/backend-commercial.js'
import { commercialWorkflow } from './backend-workflow.js'
import { requireCurrentSession, requireRealSession, sessionRevision } from '../../iam/infrastructure/session.js'

export const IAM_BLOCK = 'Inicia sesión con un usuario autorizado para registrar operaciones.'
const permission = (kind, write = false) => {
  if (!['purchase', 'sale'].includes(kind)) throw new Error('Tipo de operación no válido.')
  return kind === 'purchase' ? (write ? PERMISSIONS.PURCHASES_CREATE : PERMISSIONS.PURCHASES_READ) : (write ? PERMISSIONS.SALES_CREATE : PERMISSIONS.SALES_READ)
}
export const useCommercialStore = defineStore('real-commercial', {
  state: () => ({ purchases: [], sales: [], lots: {}, loading: false, loadError: null, submitting: false, error: null, activeDocumentId: null, warning: null, needsReview: false }),
  getters: { writeBlocked: state => state.needsReview ? 'Resultado incierto: consulta el documento antes de volver a enviar.' : useAuthStore().can(PERMISSIONS.PURCHASES_CREATE) || useAuthStore().can(PERMISSIONS.SALES_CREATE) ? null : IAM_BLOCK },
  actions: {
    upsert(kind, document) {
      const rows = kind === 'purchase' ? this.purchases : this.sales
      const adapted = adaptDocument(document, useProductsStore().products)
      const index = rows.findIndex(d => d.id === document.id)
      if (index < 0) rows.push(adapted)
      else rows[index] = adapted
      return adapted
    },
    async load(kind, id = null) {
      useAuthStore().requirePermission(permission(kind))
      const revision = sessionRevision()
      this.loading = true; this.loadError = null
      try {
        await useProductsStore().loadProducts()
        requireCurrentSession(revision)
        const response = id ? await api.getDocument(kind, id) : await api.getDocuments(kind)
        requireCurrentSession(revision)
        if (id) this.upsert(kind, response.data)
        else this[kind === 'purchase' ? 'purchases' : 'sales'] = response.data.map(d => adaptDocument(d, useProductsStore().products))
      } catch (error) {
        requireCurrentSession(revision)
        this.loadError = api.commercialError(error)
        throw new Error(this.loadError)
      } finally { if (revision === sessionRevision()) this.loading = false }
    },
    async loadLots(productId) {
      const revision = sessionRevision()
      try {
        const { data } = await api.getLots(productId)
        requireCurrentSession(revision)
        this.lots[productId] = data
      } catch (error) {
        requireCurrentSession(revision)
        throw new Error(api.commercialError(error))
      }
    },
    workflow(revision) {
      const checkSession = () => requireCurrentSession(revision)
      return commercialWorkflow({ api, resolveUser: requireRealSession, checkSession, refresh: async kind => {
        this.lots = {}
        await this.load(kind)
      } })
    },
    async register(kind, lines) {
      useAuthStore().requirePermission(permission(kind, true))
      const revision = sessionRevision()
      if (this.needsReview) throw new Error(this.writeBlocked)
      if (this.submitting) throw new Error('Hay una solicitud en curso.')
      this.submitting = true; this.error = null; this.activeDocumentId = null
      let attempted = false
      try {
        const payload = createPayload(lines, useProductsStore().products, this.lots, kind)
        const document = await this.workflow(revision).create(kind, () => { attempted = true; return payload })
        requireCurrentSession(revision)
        this.activeDocumentId = document.id
        const adapted = this.upsert(kind, document)
        try { await this.load(kind) } catch {
          requireCurrentSession(revision)
          this.warning = 'El borrador se creó, pero no se pudo actualizar el listado. Refresca antes de continuar.'
        }
        requireCurrentSession(revision)
        return adapted
      } catch (error) {
        requireCurrentSession(revision)
        if (attempted && (!error.response || error.response.status >= 500)) this.needsReview = true
        this.error = api.commercialError(error, true); throw new Error(this.error)
      }
      finally { if (revision === sessionRevision()) this.submitting = false }
    },
    async changeDraft(kind, id, expectedRevision, lines = null) {
      useAuthStore().requirePermission(permission(kind, true))
      const revision = sessionRevision()
      if (this.submitting || this.needsReview) throw new Error(this.writeBlocked || 'Hay una solicitud en curso.')
      this.submitting = true
      try {
        const response = lines
          ? await api.updateDraft(kind, id, { expectedRevision, ...createPayload(lines, useProductsStore().products, this.lots, kind) })
          : await api.cancelDraft(kind, id, expectedRevision)
        requireCurrentSession(revision)
        return this.upsert(kind, response.data)
      } catch (error) {
        requireCurrentSession(revision)
        throw new Error(api.commercialError(error, true), { cause: error })
      } finally { if (revision === sessionRevision()) this.submitting = false }
    },
    async confirm(kind, id) {
      useAuthStore().requirePermission(permission(kind, true))
      const revision = sessionRevision()
      if (this.needsReview) throw new Error(this.writeBlocked)
      if (this.submitting) throw new Error('Hay una confirmación en curso.')
      this.submitting = true; this.error = null; this.warning = null
      try {
        const result = await this.workflow(revision).confirm(kind, id)
        requireCurrentSession(revision)
        this.upsert(kind, result.document)
        if (result.refreshError) this.warning = 'La operación fue confirmada, pero no se pudo refrescar el stock. Actualiza antes de continuar.'
        return result.document
      } catch (error) {
        requireCurrentSession(revision)
        this.error = api.commercialError(error, true)
        // Read-only reconciliation, never retry a POST automatically (including 409).
        try { await this.load(kind, id) } catch { /* loadError remains visible */ }
        requireCurrentSession(revision)
        throw new Error(this.error)
      } finally { if (revision === sessionRevision()) this.submitting = false }
    }
  }
})
