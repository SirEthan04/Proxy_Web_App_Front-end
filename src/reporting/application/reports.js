import { defineStore } from 'pinia'
import { getSalesSummary, getTopProducts } from '../infrastructure/reports-api.js'
import { reportParams, adaptSummary, adaptTopProducts } from '../domain/report-contract.js'
import { queryError } from '../../shared/infrastructure/query-client.js'
import { sessionRevision } from '../../iam/infrastructure/session.js'
import { useAuthStore } from '../../iam/application/auth.js'
import { PERMISSIONS } from '../../iam/domain/permissions.js'
export const useReportsStore = defineStore('real-reports', {
  state: () => ({ summary: null, topProducts: [], loading: false, loadError: null, appliedFilters: null }),
  actions: {
    async loadReports(filters = {}) {
      if (!useAuthStore().can(PERMISSIONS.REPORTS_READ) || this.loading) return
      const revision = sessionRevision()
      this.summary = null; this.topProducts = []; this.loadError = null; this.appliedFilters = null
      let params
      try { params = reportParams(filters) }
      catch (error) { this.loadError = error.message; return }
      this.loading = true
      try {
        const [summary, top] = await Promise.all([getSalesSummary(params), getTopProducts(params)])
        if (revision !== sessionRevision()) return
        const adaptedSummary = adaptSummary(summary.data)
        const adaptedTop = adaptTopProducts(top.data)
        this.summary = adaptedSummary; this.topProducts = adaptedTop; this.appliedFilters = params
      } catch (error) {
        if (revision === sessionRevision()) this.loadError = queryError(error)
      } finally { if (revision === sessionRevision()) this.loading = false }
    }
  }
})
