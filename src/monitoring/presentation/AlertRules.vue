<script setup>
import { onMounted, reactive, ref } from 'vue'
import Button from 'primevue/button'
import RequestState from '../../shared/presentation/components/RequestState.vue'
import { useSessionRequest } from '../../shared/presentation/utils/session-request.js'
import { getAlertRules, updateAlertRules, evaluateAlerts } from '../infrastructure/alerts-api.js'

const emit = defineEmits(['evaluated'])
const rules = useSessionRequest()
const save = useSessionRequest()
const evaluation = useSessionRequest()
const { data, busy, error, run } = rules
const { busy: saving, error: saveError, data: saved } = save
const { busy: evaluating, error: evaluationError, data: result } = evaluation
const flags = {
  lowStockEnabled: 'Stock bajo', outOfStockEnabled: 'Sin stock',
  expiringEnabled: 'Próximo a vencer', expiredEnabled: 'Vencido'
}
const draft = reactive({})
const reason = ref('')
let attempt
async function reload() {
  const values = await run(getAlertRules)
  if (values) Object.assign(draft, values)
}
async function submit() {
  const body = { advanceDays: Number(draft.advanceDays), expectedVersion: data.value.version }
  for (const key of Object.keys(flags)) body[key] = draft[key]
  const value = await save.run(() => updateAlertRules(body))
  if (value) { data.value = value; Object.assign(draft, value) }
}
async function evaluate() {
  const normalized = reason.value.trim()
  if (!normalized || evaluating.value) return
  if (attempt?.reason !== normalized) attempt = { reason: normalized, key: crypto.randomUUID() }
  const value = await evaluation.run(() => evaluateAlerts(attempt.reason, attempt.key))
  if (value) { attempt = null; reason.value = ''; emit('evaluated') }
}
onMounted(reload)
</script>
<template>
  <details class="panel">
    <summary>Reglas y evaluación de alertas</summary>
    <RequestState :loading="busy" :error="error" @retry="reload" />
    <form v-if="data" class="form-grid" @submit.prevent="submit">
      <h2 class="span-2">Reglas vigentes</h2>
      <div class="field"><label for="alert-advance">Días de anticipación</label><input id="alert-advance" v-model="draft.advanceDays" type="number" required min="0" max="365" /></div>
      <label v-for="(title, key) in flags" :key="key"><input v-model="draft[key]" type="checkbox" /> {{ title }}</label>
      <div class="form-actions">
        <Button type="submit" :disabled="saving || busy">Guardar reglas</Button>
        <Button outlined :disabled="saving || busy" @click="reload">Recargar reglas</Button>
      </div>
      <p v-if="saveError" role="alert">{{ saveError }}</p>
      <p v-else-if="saved" role="status">Reglas guardadas.</p>
    </form>
    <form class="form-grid" @submit.prevent="evaluate">
      <h2 class="span-2">Ejecutar una evaluación</h2>
      <div class="field"><label for="alert-evaluation-reason">Motivo</label><input id="alert-evaluation-reason" v-model="reason" maxlength="255" required /></div>
      <div class="form-actions"><Button type="submit" :disabled="evaluating || !reason.trim()">Evaluar alertas</Button></div>
    </form>
    <p v-if="evaluationError" role="alert">{{ evaluationError }}</p>
    <p v-else-if="result" role="status">Evaluación del {{ result.businessDate }}. Productos: {{ result.productsExamined }} · Lotes: {{ result.lotsExamined }} · Creadas: {{ result.createdAlertIds.length }} · Resueltas: {{ result.resolvedAlertIds.length }}.</p>
  </details>
</template>
