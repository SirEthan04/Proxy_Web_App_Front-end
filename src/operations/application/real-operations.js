import { defineStore } from 'pinia'
import * as api from '../infrastructure/real-operations-api.js'
import { adaptMovements, adaptWastes, adaptCount, adaptLots } from '../infrastructure/real-operations.assembler.js'
import { prepareWaste, prepareCount } from '../domain/real-operations.js'
import { useAuthStore } from '../../iam/application/auth.js'
import { PERMISSIONS } from '../../iam/domain/permissions.js'
import { useProductsStore } from '../../inventory/application/inventory.js'
import { requireCurrentSession, sessionRevision } from '../../iam/infrastructure/session.js'
export const useRealOperationsStore = defineStore('real-operations', {
  state: () => ({ movements: [], wastes: [], count: null, loadingMovements: false, loadingWastes: false, loadingCount: false, movementsError: null, wastesError: null, countError: null, submitting: false, error: null, warning: null, needsReview: false }),
  actions: {
    async loadMovements() {
      if (this.loadingMovements) return
      const revision = sessionRevision()
      this.loadingMovements = true; this.movementsError = null; this.movements = []
      try {
        const { data } = await api.getMovements()
        if (revision === sessionRevision()) this.movements = adaptMovements(data)
      } catch (e) {
        if (revision === sessionRevision()) this.movementsError = api.operationsError(e)
      } finally { if (revision === sessionRevision()) this.loadingMovements = false }
    },
    async loadWastes() {
      if (this.loadingWastes) return
      const revision = sessionRevision()
      this.loadingWastes = true; this.wastesError = null; this.wastes = []
      try {
        const { data } = await api.getRealWastes()
        if (revision === sessionRevision()) this.wastes = adaptWastes(data)
      } catch (e) {
        if (revision === sessionRevision()) this.wastesError = api.operationsError(e)
      } finally { if (revision === sessionRevision()) this.loadingWastes = false }
    },
    async loadCount(id) {
      if (this.loadingCount) return
      const revision = sessionRevision()
      this.loadingCount = true; this.countError = null; this.count = null
      try {
        const { data } = await api.getInventoryCount(id)
        if (revision === sessionRevision()) this.count = adaptCount(data)
      } catch (e) {
        if (revision === sessionRevision()) this.countError = api.operationsError(e)
      } finally { if (revision === sessionRevision()) this.loadingCount = false }
    },
    async registerWaste(draft) { return this.register('waste', draft) },
    async registerCount(draft) { return this.register('count', draft) },
    async register(kind, draft) {
      useAuthStore().requirePermission(kind === 'waste' ? PERMISSIONS.WASTE_WRITE : PERMISSIONS.OPERATIONS_WRITE)
      const revision = sessionRevision()
      if (this.submitting) throw new Error('Hay una solicitud en curso.')
      if (this.needsReview) throw new Error('Resultado anterior incierto: verifica los registros con el equipo antes de volver a enviar.')
      this.submitting = true; this.error = null; this.warning = null
      let attempted = false
      const inventory = useProductsStore()
      try {
        await inventory.loadProducts()
        requireCurrentSession(revision)
        let result
        if (kind === 'waste') {
          const lots = await loadRealLots(draft.productId)
          requireCurrentSession(revision)
          const payload = prepareWaste(draft, inventory.products, lots)
          attempted = true
          result = adaptWastes([(await api.createRealWaste(payload)).data])[0]
        } else {
          const ids = [...new Set(draft.items.map(i => i.productId))]
          const lots = (await Promise.all(ids.map(loadRealLots))).flat()
          requireCurrentSession(revision)
          const payload = prepareCount(draft, inventory.products, lots)
          attempted = true
          result = adaptCount((await api.createInventoryCount(payload)).data)
          requireCurrentSession(revision)
          this.count = result
        }
        requireCurrentSession(revision)
        // Authoritative response is successful even if a later GET fails.
        const refresh = await Promise.allSettled([inventory.loadProducts(), this.loadMovements(), ...(kind === 'waste' ? [this.loadWastes()] : [])])
        requireCurrentSession(revision)
        if (refresh.some(r => r.status === 'rejected') || this.movementsError || kind === 'waste' && this.wastesError) this.warning = 'Registro guardado, pero no se pudieron refrescar todos los datos. Recarga antes de continuar.'
        return result
      } catch (e) {
        requireCurrentSession(revision)
        if (attempted && (!e.response || e.response.status >= 500)) this.needsReview = true
        this.error = api.operationsError(e) + (this.needsReview ? ' El resultado puede ser incierto; no repitas el registro sin verificarlo.' : '')
        throw new Error(this.error)
      } finally { if (revision === sessionRevision()) this.submitting = false }
    }
  }
})
// Form-scoped lot reads have no stock cache: Inventory remains the source of stock.
export async function loadRealLots(productId) { return adaptLots((await api.getLots(productId)).data) }
