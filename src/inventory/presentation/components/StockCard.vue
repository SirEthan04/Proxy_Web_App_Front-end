<script setup>
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import RequestState from '../../../shared/presentation/components/RequestState.vue'
import ResultTable from '../../../shared/presentation/components/ResultTable.vue'
import { useSessionRequest } from '../../../shared/presentation/utils/session-request.js'
import { formatDate } from '../../../shared/presentation/utils/presentation.js'
import { getStockCard } from '../../infrastructure/inventory-api.js'

const props = defineProps({ productId: { type: String, required: true } })
const from = ref('')
const to = ref('')
const pageSize = ref(25)
const requestedPage = ref(1)
const { data, error, busy, run, reset } = useSessionRequest()
let applied = {}
const columns = [
  ['createdAt', 'Fecha', formatDate], ['movementType', 'Movimiento'], ['entry', 'Entrada'], ['exit', 'Salida'],
  ['estimatedOpeningBalance', 'Saldo inicial estimado'], ['estimatedClosingBalance', 'Saldo final estimado'],
  ['lotId', 'Lote'], ['sourceType', 'Origen'], ['sourceId', 'Referencia']
]
function load(page = 1) {
  requestedPage.value = page
  return run(() => getStockCard(props.productId, { ...applied, page }))
}
function apply() {
  applied = { ...(from.value && { from: from.value }), ...(to.value && { to: to.value }), pageSize: Number(pageSize.value) }
  data.value = null
  void load()
}
watch(() => props.productId, () => { reset(); applied = {}; from.value = ''; to.value = ''; pageSize.value = 25; void load() }, { immediate: true })
</script>
<template>
  <section class="panel">
    <h2>Kardex del producto</h2>
    <p>El stock actual es el registrado por el sistema. Los saldos históricos se reconstruyen a partir de los movimientos disponibles y son estimados.</p>
    <form class="report-filters" @submit.prevent="apply">
      <div class="field"><label for="card-from">Desde (UTC)</label><input id="card-from" v-model="from" type="date" /></div>
      <div class="field"><label for="card-to">Hasta (UTC)</label><input id="card-to" v-model="to" type="date" :min="from" /></div>
      <div class="field"><label for="card-size">Filas por página</label><input id="card-size" v-model="pageSize" type="number" min="1" max="100" required /></div>
      <Button type="submit" :disabled="busy">Aplicar</Button>
    </form>
    <RequestState :loading="busy" :error="error" @retry="load(requestedPage)" />
    <template v-if="data && !busy && !error">
      <p>Stock actual: {{ data.currentStock }} · Movimiento neto registrado: {{ data.recordedNetMovement }} · Saldo inicial estimado del periodo: {{ data.estimatedPeriodOpeningBalance ?? 'No disponible' }}</p>
      <ul v-if="data.warnings.length"><li v-for="warning in data.warnings" :key="warning">{{ warning }}</li></ul>
      <ResultTable :rows="data.items" :columns="columns" label="Movimientos del kardex" />
      <div class="form-actions">
        <Button outlined :disabled="data.page <= 1" @click="load(data.page - 1)">Anterior</Button>
        <span>Página {{ data.page }} · {{ data.totalItems }} movimientos</span>
        <Button outlined :disabled="data.page * data.pageSize >= data.totalItems" @click="load(data.page + 1)">Siguiente</Button>
      </div>
    </template>
  </section>
</template>
