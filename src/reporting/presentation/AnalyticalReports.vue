<script setup>
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import RequestState from '../../shared/presentation/components/RequestState.vue'
import ResultTable from '../../shared/presentation/components/ResultTable.vue'
import { useSessionRequest } from '../../shared/presentation/utils/session-request.js'
import { getAnalyticalReport } from '../infrastructure/reports-api.js'

const definitions = {
  'purchases-summary': { label: 'Resumen de compras', fields: ['from', 'to'], columns: [['purchasesCount', 'Compras confirmadas'], ['grossAcquisitionAmount', 'Importe bruto']] },
  'wastes-summary': { label: 'Mermas por producto', fields: ['from', 'to', 'limit'], rows: 'products', columns: [['productName', 'Producto'], ['wasteCount', 'Registros'], ['unitsWasted', 'Unidades perdidas']] },
  'expiring-lots': { label: 'Lotes próximos a vencer y vencidos', fields: ['days', 'limit'], rows: 'lots', columns: [['productName', 'Producto'], ['lotCode', 'Lote'], ['expirationDate', 'Vencimiento'], ['daysToExpiration', 'Días al vencimiento'], ['expirationStatus', 'Estado'], ['availableUnits', 'Unidades']] },
  'inventory-aging': { label: 'Antigüedad de inventario', fields: ['limit'], rows: 'lots', columns: [['productName', 'Producto'], ['lotCode', 'Lote'], ['receivedAtUtc', 'Recepción UTC'], ['ageDays', 'Días'], ['availableUnits', 'Unidades'], ['dataQuality', 'Calidad del dato']] },
  'slow-moving-products': { label: 'Productos de baja rotación', fields: ['from', 'to', 'maxSoldUnits', 'limit'], rows: 'products', columns: [['productName', 'Producto'], ['currentStock', 'Stock actual'], ['grossSoldUnits', 'Unidades vendidas'], ['returnedUnitsForPeriodSales', 'Unidades devueltas'], ['classification', 'Clasificación']] },
  'inventory-discrepancies': { label: 'Diferencias de inventario', fields: ['from', 'to', 'reconciled', 'limit'], rows: 'items', columns: [['productName', 'Producto'], ['countedAtUtc', 'Fecha UTC'], ['countStatus', 'Estado del conteo'], ['expectedQuantity', 'Registrado'], ['countedQuantity', 'Contado'], ['difference', 'Diferencia'], ['appliedAtUtc', 'Conciliado en UTC']] }
}
const fields = {
  from: { label: 'Desde (UTC)', type: 'date' }, to: { label: 'Hasta (UTC)', type: 'date' },
  days: { label: 'Días de anticipación', type: 'number', min: 0, max: 365 },
  limit: { label: 'Límite de resultados', type: 'number', min: 1, max: 100 },
  maxSoldUnits: { label: 'Máximo de unidades vendidas', type: 'number', min: 0, max: 1000000 },
  reconciled: { label: 'Conciliados' }
}
const selected = ref('purchases-summary')
const inputs = ref({})
const current = computed(() => definitions[selected.value])
const { data, error, busy, run, reset } = useSessionRequest()
const rows = computed(() => data.value ? current.value.rows ? data.value[current.value.rows] : [data.value] : [])
function load() {
  const params = Object.fromEntries(current.value.fields.filter(key => inputs.value[key] !== undefined && inputs.value[key] !== '').map(key => [key, inputs.value[key]]))
  if (Boolean(params.from) !== Boolean(params.to)) {
    error.value = 'Indica ambas fechas o deja las dos vacías.'
    return
  }
  void run(() => getAnalyticalReport(selected.value, params))
}
</script>
<template>
  <section class="panel">
    <h2>Reportes analíticos</h2>
    <form class="report-filters" @submit.prevent="load">
      <div class="field">
        <label for="analytical-report">Reporte</label>
        <select id="analytical-report" v-model="selected" @change="inputs = {}; reset()">
          <option v-for="(item, key) in definitions" :key="key" :value="key">{{ item.label }}</option>
        </select>
      </div>
      <div v-for="key in current.fields" :key="key" class="field">
        <label :for="'report-' + key">{{ fields[key].label }}</label>
        <select v-if="key === 'reconciled'" :id="'report-' + key" v-model="inputs[key]">
          <option value="">Todos</option><option value="true">Sí</option><option value="false">No</option>
        </select>
        <input v-else :id="'report-' + key" v-model="inputs[key]" :type="fields[key].type" :min="key === 'to' ? inputs.from : fields[key].min" :max="fields[key].max" />
      </div>
      <Button type="submit" :disabled="busy">Consultar</Button>
    </form>
    <RequestState :loading="busy" :error="error" @retry="load" />
    <template v-if="data && !busy && !error">
      <p v-if="data.period">{{ data.period.from }} a {{ data.period.to }} · {{ data.period.timeZone }}</p>
      <p v-if="data.snapshotAtUtc">Corte UTC: {{ data.snapshotAtUtc }}</p>
      <p v-if="data.truncated || data.productsTruncated" role="status">Se alcanzó el límite de resultados.</p>
      <p v-if="selected === 'wastes-summary'">Registros: {{ data.wasteCount }} · Unidades perdidas: {{ data.unitsWasted }}</p>
      <ResultTable :rows="rows" :columns="current.columns" :label="current.label" />
    </template>
  </section>
</template>
