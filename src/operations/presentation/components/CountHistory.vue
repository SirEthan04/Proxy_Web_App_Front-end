<script setup>
import { onMounted, reactive, ref } from 'vue'
import Button from 'primevue/button'
import RequestState from '../../../shared/presentation/components/RequestState.vue'
import { useSessionRequest } from '../../../shared/presentation/utils/session-request.js'
import { formatDate, statusLabel } from '../../../shared/presentation/utils/presentation.js'
import { getInventoryCounts } from '../../infrastructure/real-operations-api.js'
import { useProductsStore } from '../../../inventory/application/inventory.js'

defineExpose({ reload: () => load(data.value?.page || 1) })
const emit = defineEmits(['select'])
const inventory = useProductsStore()
const filters = reactive({ from: '', to: '', status: '', productId: '', userId: '', pageSize: 20 })
const { data, error, busy, run } = useSessionRequest()
const requestedPage = ref(1)
let applied = {}
function load(page = 1) {
  requestedPage.value = page
  return run(() => getInventoryCounts({ ...applied, page }))
}
function apply() {
  const { from, to, ...rest } = filters
  applied = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== ''))
  if (from) applied.from = from + 'T00:00:00.000Z'
  if (to) applied.to = to + 'T23:59:59.999Z'
  void load()
}
onMounted(() => load())
</script>
<template>
  <section class="panel">
    <h2>Historial de conteos</h2>
    <form class="report-filters" @submit.prevent="apply">
      <div class="field"><label for="counts-from">Desde (UTC)</label><input id="counts-from" v-model="filters.from" type="date" /></div>
      <div class="field"><label for="counts-to">Hasta (UTC)</label><input id="counts-to" v-model="filters.to" type="date" :min="filters.from" /></div>
      <div class="field">
        <label for="counts-product">Producto</label>
        <select id="counts-product" v-model="filters.productId"><option value="">Todos</option><option v-for="item in inventory.products" :key="item.id" :value="item.id">{{ item.name }}</option></select>
      </div>
      <div class="field"><label for="counts-user">Identificador del responsable</label><input id="counts-user" v-model.trim="filters.userId" /></div>
      <div class="field">
        <label for="counts-status">Estado</label>
        <select id="counts-status" v-model="filters.status"><option value="">Todos</option><option value="Draft">Borrador</option><option value="Confirmed">Confirmado</option><option value="Cancelled">Cancelado</option></select>
      </div>
      <div class="field"><label for="counts-size">Filas por página</label><input id="counts-size" v-model="filters.pageSize" type="number" min="1" max="100" /></div>
      <Button type="submit" :disabled="busy">Aplicar</Button>
    </form>
    <RequestState :loading="busy" :error="error" @retry="load(requestedPage)" />
    <template v-if="data && !busy && !error">
      <div v-if="data.items.length" class="table-scroll" role="region" aria-label="Conteos físicos" tabindex="0">
        <table>
          <thead><tr><th>Fecha</th><th>Estado</th><th>Ítems</th><th>Ítems con diferencia</th><th>Diferencia neta</th><th>Detalle</th></tr></thead>
          <tbody><tr v-for="row in data.items" :key="row.id">
            <td>{{ formatDate(row.countedAt) }}</td><td>{{ statusLabel(row.status, 'count') }}</td><td>{{ row.itemCount }}</td>
            <td>{{ row.differentItemCount }}</td><td>{{ row.totalDifference }}</td>
            <td><Button text @click="emit('select', row.id)">Consultar conteo</Button></td>
          </tr></tbody>
        </table>
      </div>
      <p v-else>No hay conteos para estos filtros.</p>
      <div class="form-actions">
        <Button outlined :disabled="data.page <= 1" @click="load(data.page - 1)">Anterior</Button>
        <span>Página {{ data.page }} · {{ data.totalCount }} conteos</span>
        <Button outlined :disabled="data.page * data.pageSize >= data.totalCount" @click="load(data.page + 1)">Siguiente</Button>
      </div>
    </template>
  </section>
</template>
