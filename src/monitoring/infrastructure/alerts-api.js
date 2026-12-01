import { queryApi } from '../../shared/infrastructure/query-client.js'
export const getAlerts = () => queryApi.get('/alerts')
export const getAlert = id => queryApi.get(`/alerts/${encodeURIComponent(id)}`)
export const attendAlert = id => queryApi.patch(`/alerts/${encodeURIComponent(id)}/attention`)
export const getAlertRules = () => queryApi.get('/alert-rules')
export const updateAlertRules = body => queryApi.put('/alert-rules', body)
export const evaluateAlerts = (reason, key) => queryApi.post('/alerts/evaluations', { reason }, { headers: { 'Idempotency-Key': key } })
