import { defineStore } from 'pinia'
import { getAlerts, getAlert } from '../infrastructure/alerts-api.js'
import { adaptAlerts, adaptAlert } from '../infrastructure/alerts.assembler.js'
import { queryError } from '../../shared/infrastructure/query-client.js'
import { sessionRevision } from '../../iam/infrastructure/session.js'
export const useAlertsStore = defineStore('real-alerts', {
  state: () => ({ alerts: [], loading: false, loadError: null, detail: null, detailLoading: false, detailError: null }),
  actions: {
    async loadAlerts() {
      if (this.loading) return
      const revision = sessionRevision()
      this.loading = true; this.loadError = null; this.alerts = []
      try {
        const { data } = await getAlerts()
        if (revision === sessionRevision()) this.alerts = adaptAlerts(data)
      } catch (error) {
        if (revision === sessionRevision()) this.loadError = queryError(error)
      } finally { if (revision === sessionRevision()) this.loading = false }
    },
    async loadDetail(id) {
      if (this.detailLoading) return
      const revision = sessionRevision()
      this.detailLoading = true; this.detailError = null; this.detail = null
      try {
        const { data } = await getAlert(id)
        if (revision === sessionRevision()) this.detail = adaptAlert(data)
      } catch (error) {
        if (revision === sessionRevision()) this.detailError = queryError(error)
      } finally { if (revision === sessionRevision()) this.detailLoading = false }
    }
  }
})
