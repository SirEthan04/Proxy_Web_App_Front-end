<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import { useConfirm } from 'primevue/useconfirm'
import RequestState from '../../../shared/presentation/components/RequestState.vue'
import ResultTable from '../../../shared/presentation/components/ResultTable.vue'
import { useSessionRequest } from '../../../shared/presentation/utils/session-request.js'
import { formatDate } from '../../../shared/presentation/utils/presentation.js'
import { useAuthStore } from '../../../iam/application/auth.js'
import { sessionRevision } from '../../../iam/infrastructure/session.js'
import { getReconciliations, reconcileCount } from '../../infrastructure/real-operations-api.js'
const props = defineProps({ count: { type: Object, required: true } })
const emit = defineEmits(['applied'])
const auth = useAuthStore()
const confirm = useConfirm()
const { data, busy, error, run, reset } = useSessionRequest()
const write = useSessionRequest()
const { busy: saving, error: saveError } = write
const reason = ref('')
let attempt
const canApply = computed(() => auth.user?.role === 'Administrador' && data.value?.length === 0
  && props.count.status === 'Confirmed' && props.count.items.length > 0 && props.count.items.every(item => item.lotId))
const columns = [['productId', 'Producto'], ['lotId', 'Lote'], ['previousQuantity', 'Anterior'], ['resultingQuantity', 'Resultante'], ['quantityDelta', 'Variación'], ['movementId', 'Movimiento']]
const load = () => run(() => getReconciliations(props.count.id))
watch(() => props.count.id, () => { reset(); write.reset(); attempt = null; reason.value = ''; void load() }, { immediate: true })
function submit() {
  const id = props.count.id
  const normalized = reason.value.trim()
  if (!canApply.value || !normalized || saving.value) return
  if (attempt?.reason !== normalized) attempt = { reason: normalized, key: crypto.randomUUID() }
  const key = attempt.key
  const revision = sessionRevision()
  confirm.require({
    header: 'Aplicar conciliación', message: 'La conciliación ajustará las existencias de los lotes de este conteo.',
    rejectLabel: 'Cancelar', acceptLabel: 'Aplicar', defaultFocus: 'reject', accept: async () => {
      if (revision !== sessionRevision() || props.count.id !== id) return
      if (await write.run(() => reconcileCount(id, normalized, key))) {
        reason.value = ''; attempt = null
        await load()
        emit('applied', id)
      }
    }
  })
}
</script>
<template>
  <section class="panel">
    <h2>Conciliaciones del conteo</h2>
    <RequestState :loading="busy" :error="error" @retry="load" />
    <p v-if="data && !data.length">Aún no hay conciliaciones aplicadas.</p>
    <div v-for="row in data || []" :key="row.id">
      <p>{{ row.status }} · {{ formatDate(row.appliedAt) }} · {{ row.reason }}</p>
      <ResultTable :columns="columns" :rows="row.items" label="Ajustes de la conciliación" />
    </div>
    <form v-if="canApply" class="report-filters" @submit.prevent="submit">
      <div class="field"><label for="reconcile-reason">Motivo de la conciliación</label><input id="reconcile-reason" v-model.trim="reason" maxlength="255" required /></div>
      <Button type="submit" :disabled="saving || !reason">Conciliar conteo</Button>
    </form>
    <p v-if="saveError" role="alert">{{ saveError }}</p>
  </section>
</template>
