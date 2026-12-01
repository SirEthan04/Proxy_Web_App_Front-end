import { queryApi } from '../../shared/infrastructure/query-client.js'
import { reportParams } from '../domain/report-contract.js'
import { useAuthStore } from '../../iam/application/auth.js'
import { PERMISSIONS } from '../../iam/domain/permissions.js'
export function getDashboard(params) {
  useAuthStore().requirePermission(PERMISSIONS.DASHBOARD_READ)
  return queryApi.get('/reports/dashboard', { params })
}

export function getAnalyticalReport(report, params) {
  useAuthStore().requirePermission(PERMISSIONS.REPORTS_READ)
  return queryApi.get('/reports/' + encodeURIComponent(report), { params })
}
export function getSalesSummary(filters) {
  useAuthStore().requirePermission(PERMISSIONS.REPORTS_READ)
  const { limit, ...params } = reportParams(filters)
  return queryApi.get('/reports/sales-summary', { params })
}
export function getTopProducts(filters) {
  useAuthStore().requirePermission(PERMISSIONS.REPORTS_READ)
  return queryApi.get('/reports/top-products', { params: reportParams(filters) })
}
