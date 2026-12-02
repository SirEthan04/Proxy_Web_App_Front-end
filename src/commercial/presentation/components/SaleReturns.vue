<script setup>
import { computed, reactive, ref, watch } from 'vue'
import Button from 'primevue/button'
import { useConfirm } from 'primevue/useconfirm'
import RequestState from '../../../shared/presentation/components/RequestState.vue'
import ResultTable from '../../../shared/presentation/components/ResultTable.vue'
import { useSessionRequest } from '../../../shared/presentation/utils/session-request.js'
import { useAuthStore } from '../../../iam/application/auth.js'
import { sessionRevision } from '../../../iam/infrastructure/session.js'
import { useProductsStore } from '../../../inventory/application/inventory.js'
import { formatDate } from '../../../shared/presentation/utils/presentation.js'
import { commercialError, getReturns, registerReturn } from '../../infrastructure/real-commercial-api.js'

const props = defineProps({ sale: { type: Object, required: true } })
const auth = useAuthStore()
const inventory = useProductsStore()
const confirm = useConfirm()
const { run, busy, error, data, reset } = useSessionRequest(commercialError)
const write = useSessionRequest(commercialError)
const { busy: saving, error: saveError } = write
const draft = reactive({})
const reason = ref('')
const feedback = ref('')
let attempt
const available = computed(() => (data.value?.quantities ?? []).filter(row => row.remainingReturnableQuantity > 0))
const name = lineId => props.sale.lines.find(line => line.id === lineId)?.productName || lineId
const columns = [['productId', 'Producto', id => inventory.products.find(p => p.id === id)?.name || id],
  ['quantity', 'Unidades'], ['lotId', 'Lote verificado'], ['restocked', 'Reincorporada', value => value ? 'Sí' : 'No'],
  ['dispositionReason', 'Resultado']]
const load = () => run(() => getReturns(props.sale.id))
watch(() => props.sale.id, () => {
  reset(); write.reset(); reason.value = ''; feedback.value = ''; attempt = null
  for (const key of Object.keys(draft)) delete draft[key]
  void load()
}, { immediate: true })
watch(available, rows => {
  for (const row of rows) draft[row.saleItemId] ??= { quantity: 0, merchandiseFit: false, restockRequested: false, lotId: '' }
}, { flush: 'sync' })
function submit() {
  const id = props.sale.id
  const revision = sessionRevision()
  const items = available.value.map(row => ({ saleItemId: row.saleItemId, ...draft[row.saleItemId] }))
    .filter(item => Number(item.quantity) > 0)
    .map(item => ({ ...item, quantity: Number(item.quantity), lotId: item.lotId.trim() || null }))
  if (auth.user?.role !== 'Administrador' || saving.value || !items.length || !reason.value.trim()) {
    feedback.value = 'Indica un motivo y al menos una cantidad a devolver.'
    return
  }
  const body = { reason: reason.value.trim(), items }
  const signature = JSON.stringify(body)
  if (attempt?.signature !== signature) attempt = { signature, key: crypto.randomUUID() }
  const key = attempt.key
  confirm.require({
    header: 'Registrar devolución', message: 'El backend verificará el lote, el estado de la mercadería y las cantidades antes de ajustar existencias.',
    rejectLabel: 'Cancelar', acceptLabel: 'Registrar', defaultFocus: 'reject',
    accept: async () => {
      if (revision !== sessionRevision() || props.sale.id !== id || saving.value) return
      const result = await write.run(() => registerReturn(id, body, key))
      if (result) {
        for (const row of Object.values(draft)) row.quantity = 0
        attempt = null; reason.value = ''; feedback.value = 'Devolución registrada.'
        await Promise.allSettled([load(), inventory.loadProducts()])
      }
    }
  })
}
</script>
<template>
  <section class="panel">
    <h2>Devoluciones</h2>
    <RequestState :loading="busy" :error="error" @retry="load" />
    <template v-if="data && !busy && !error">
      <p v-if="!data.returns.length">Esta venta aún no tiene devoluciones.</p>
      <article v-for="returned in data.returns" :key="returned.id">
        <h3>{{ formatDate(returned.createdAt) }} · {{ returned.reason }}</h3>
        <ResultTable :columns="columns" :rows="returned.items" label="Detalles de devolución" />
      </article>
      <form v-if="auth.user?.role === 'Administrador' && available.length" @submit.prevent="submit">
        <h3>Registrar devolución</h3>
        <div class="field"><label for="return-reason">Motivo</label><input id="return-reason" v-model="reason" maxlength="255" required :disabled="saving" /></div>
        <fieldset v-for="row in available" :key="row.saleItemId" class="panel" :disabled="saving">
          <legend>{{ name(row.saleItemId) }} · {{ row.remainingReturnableQuantity }} disponibles para devolver</legend>
          <div class="form-grid">
            <div class="field"><label :for="'return-qty-' + row.saleItemId">Cantidad</label><input :id="'return-qty-' + row.saleItemId" v-model="draft[row.saleItemId].quantity" type="number" min="0" :max="row.remainingReturnableQuantity" /></div>
            <div class="field"><label :for="'return-lot-' + row.saleItemId">GUID del lote original (opcional)</label><input :id="'return-lot-' + row.saleItemId" v-model="draft[row.saleItemId].lotId" /></div>
            <label><input v-model="draft[row.saleItemId].merchandiseFit" type="checkbox" /> Mercadería apta</label>
            <label><input v-model="draft[row.saleItemId].restockRequested" type="checkbox" /> Solicitar reincorporación</label>
          </div>
        </fieldset>
        <Button type="submit" :disabled="saving">Registrar devolución</Button>
      </form>
      <p v-if="saveError" role="alert">{{ saveError }}</p><p v-if="feedback" role="status">{{ feedback }}</p>
    </template>
  </section>
</template>
