<script setup>
import { computed, onMounted, ref } from 'vue'
import Button from 'primevue/button'
import AppLayout from '../../shared/presentation/layouts/AppLayout.vue'
import PageHeader from '../../shared/presentation/components/PageHeader.vue'
import StatCard from '../../shared/presentation/components/StatCard.vue'
import RequestState from '../../shared/presentation/components/RequestState.vue'
import { useSessionRequest } from '../../shared/presentation/utils/session-request.js'
import { formatDate, formatSoles } from '../../shared/presentation/utils/presentation.js'
import { useAuthStore } from '../../iam/application/auth.js'
import { PERMISSIONS } from '../../iam/domain/permissions.js'
import { getDashboard } from '../infrastructure/reports-api.js'

const auth = useAuthStore()
const { data, error, busy, run } = useSessionRequest()
const financial = computed(() => auth.can(PERMISSIONS.REPORTS_READ) && data.value?.canViewFinancialMetrics ? data.value.financial : null)
const from = ref('')
const to = ref('')
const metrics = [
  ['productsCount', 'Productos registrados'], ['activeProductsCount', 'Productos activos'],
  ['lowStockProductsCount', 'Productos con stock bajo'], ['outOfStockProductsCount', 'Productos sin stock'],
  ['activeStockUnits', 'Unidades activas'], ['pendingManagedAlerts', 'Alertas vigentes pendientes'],
  ['attendedActiveAlerts', 'Alertas vigentes atendidas'], ['unverifiedLegacyPendingAlerts', 'Alertas anteriores sin verificar']
]
function load() {
  if (Boolean(from.value) !== Boolean(to.value)) {
    error.value = 'Indica ambas fechas o deja las dos vacías.'
    return
  }
  return run(() => getDashboard(from.value ? { from: from.value, to: to.value } : {}))
}
onMounted(load)
</script>
<template>
  <AppLayout><div class="content">
    <PageHeader title="Dashboard" description="Indicadores de inventario, alertas y operaciones de la bodega." />
    <form v-if="auth.can(PERMISSIONS.REPORTS_READ)" class="panel report-filters" @submit.prevent="load">
      <div class="field"><label for="dashboard-from">Desde (UTC)</label><input id="dashboard-from" v-model="from" type="date" /></div>
      <div class="field"><label for="dashboard-to">Hasta (UTC)</label><input id="dashboard-to" v-model="to" type="date" :min="from" /></div>
      <Button type="submit" :disabled="busy">Consultar</Button>
    </form>
    <Button v-else outlined :disabled="busy" @click="load">Recargar</Button>
    <RequestState :loading="busy" :error="error" @retry="load" />
    <template v-if="data && !busy && !error">
      <p>Última evaluación de alertas: {{ data.operations.lastEvaluationAt ? formatDate(data.operations.lastEvaluationAt) : 'Sin evaluación registrada' }}. Las existencias corresponden al momento de la consulta.</p>
      <div class="stats-grid">
        <StatCard v-for="[key, label] in metrics" :key="key" :label="label" :value="data.operations[key]" icon="reports" />
      </div>
      <section v-if="financial" class="panel">
        <h2>Operaciones confirmadas</h2>
        <p>{{ data.from }} a {{ data.to }} · {{ data.periodTimeZone }}. Importes brutos del periodo.</p>
        <div class="stats-grid">
          <StatCard label="Ventas" :value="financial.confirmedSalesCount" icon="sale" />
          <StatCard label="Importe bruto de ventas" :value="formatSoles(financial.grossSalesAmount)" icon="sale" />
          <StatCard label="Compras" :value="financial.confirmedPurchasesCount" icon="purchase" />
          <StatCard label="Importe bruto de compras" :value="formatSoles(financial.grossPurchasesAmount)" icon="purchase" />
        </div>
      </section>
    </template>
    <nav class="quick-actions" aria-label="Acciones de la bodega">
      <router-link class="quick-action" to="/sales/new">Nueva venta</router-link>
      <router-link class="quick-action" to="/purchases/new">Nueva compra</router-link>
      <router-link class="quick-action" to="/products">Inventario</router-link>
      <router-link class="quick-action" to="/alerts">Alertas</router-link>
    </nav>
  </div></AppLayout>
</template>
