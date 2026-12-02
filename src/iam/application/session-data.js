import { watch } from 'vue'
import { sessionRevision } from '../infrastructure/session.js'
import { useCommercialStore } from '../../commercial/application/real-commercial.js'
import { useProductsStore } from '../../inventory/application/inventory.js'
import { useAlertsStore } from '../../monitoring/application/alerts.js'
import { useRealOperationsStore } from '../../operations/application/real-operations.js'
import { useReportsStore } from '../../reporting/application/reports.js'
import { useUsersStore } from './users.js'

export function resetStoresOnSessionChange(pinia) {
  const stores = [useCommercialStore, useProductsStore, useAlertsStore, useRealOperationsStore, useReportsStore, useUsersStore]
    .map(useStore => useStore(pinia))
  return watch(sessionRevision, () => {
    for (const store of stores) store.$reset()
  }, { flush: 'sync' })
}
