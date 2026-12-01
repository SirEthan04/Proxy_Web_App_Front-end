<script setup>
import './real-commercial.css'
import { useToast } from 'primevue/usetoast'
import { computed, watch, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import { t } from '../../i18n.js'
import AppLayout from '../../shared/presentation/layouts/AppLayout.vue'
import PageHeader from '../../shared/presentation/components/PageHeader.vue'
import CommercialConnection from './components/CommercialConnection.vue'
import { useCommercialStore } from '../application/real-commercial.js'
import { useAuthStore } from '../../iam/application/auth.js'
import { PERMISSIONS } from '../../iam/domain/permissions.js'
import { isTerminal, statusLabel } from '../domain/backend-commercial.js'
import { formatDate, formatMoney, commercialReference } from './format.js'
import { useRecordLabels } from '../../shared/presentation/utils/record-labels.js'
import RecordDetails from '../../shared/presentation/components/RecordDetails.vue'
import ResultTable from '../../shared/presentation/components/ResultTable.vue'
import SaleReturns from './components/SaleReturns.vue'
import RequestState from '../../shared/presentation/components/RequestState.vue'
import { useSessionRequest } from '../../shared/presentation/utils/session-request.js'
import { commercialError, getReceipt } from '../infrastructure/real-commercial-api.js'
import { useConfirm } from 'primevue/useconfirm'
import { sessionRevision } from '../../iam/infrastructure/session.js'
const props = defineProps({ kind: { type: String, required: true } })
const route = useRoute(), router = useRouter(), commercial = useCommercialStore(), auth = useAuthStore()
const connectionError = ref(null)
const toast = useToast()
const confirm = useConfirm()
const { data: receipt, busy: receiptBusy, error: receiptError, run: readReceipt, reset: resetReceipt } = useSessionRequest(commercialError)
const receiptColumns = [['currentProductName', 'Producto'], ['quantity', 'Cantidad'], ['unitAmount', 'Importe unitario'], ['subtotal', 'Subtotal'], ['lotCode', 'Lote'], ['expirationDate', 'Vencimiento']]
let loadRevision = 0
const labels = useRecordLabels(), showTechnical = ref(false)
const base = computed(() => props.kind === 'purchase' ? '/purchases' : '/sales')
const document = computed(() => (props.kind === 'purchase' ? commercial.purchases : commercial.sales).find(item => item.id === route.params.id))
const canConfirm = computed(() => auth.can(props.kind === 'purchase' ? PERMISSIONS.PURCHASES_CREATE : PERMISSIONS.SALES_CREATE))
async function load() {
  const request = ++loadRevision
  const revision = sessionRevision()
  connectionError.value = null
  try {
    await commercial.load(props.kind, String(route.params.id))
    if (request === loadRevision && revision === sessionRevision()) await labels.loadRelated(document.value?.lines.map(l => l.productId) || [])
  } catch (error) {
    if (request === loadRevision && revision === sessionRevision()) connectionError.value = error.message
  }
}
watch(() => [route.params.id, props.kind], () => { resetReceipt(); void load() }, { immediate: true })
const loadReceipt = () => readReceipt(() => getReceipt(props.kind, document.value.id))
function cancel() {
  const row = document.value
  const kind = props.kind
  const revision = sessionRevision()
  confirm.require({
    header: 'Cancelar borrador', message: 'El documento quedará cancelado y el stock no cambiará.',
    rejectLabel: 'Volver', acceptLabel: 'Cancelar borrador', defaultFocus: 'reject',
    accept: async () => {
      if (revision !== sessionRevision() || document.value?.id !== row.id) return
      try { await commercial.changeDraft(kind, row.id, row.revision); resetReceipt() }
      catch (error) {
        if (revision !== sessionRevision()) return
        toast.add({ severity: 'error', summary: 'No se pudo cancelar', detail: error.message, life: 8000 })
        if (error.cause?.response?.status === 409 && document.value?.id === row.id) await load()
      }
    }
  })
}
async function confirmDocument() {
  const revision = sessionRevision()
  if (commercial.submitting || commercial.writeBlocked || document.value?.status !== 'Draft') return
  try {
    await commercial.confirm(props.kind, document.value.id)
    if (revision !== sessionRevision()) return
    resetReceipt()
    toast.add({ severity: 'success', summary: 'Operación confirmada', detail: commercial.warning || 'La operación se confirmó y las existencias están actualizadas.', life: 8000 })
  } catch (error) {
    if (revision === sessionRevision()) toast.add({ severity: 'error', summary: 'No se pudo confirmar', detail: error.message, life: 10000 })
  }
}
function reviewConfirmation() {
  const id = document.value.id
  const revision = sessionRevision()
  confirm.require({
    header: 'Confirmar operación',
    message: 'Al confirmar el borrador, el backend actualizará las existencias.',
    acceptLabel: 'Confirmar', rejectLabel: 'Volver', defaultFocus: 'reject',
    accept: () => {
      if (revision === sessionRevision() && document.value?.id === id) return confirmDocument()
    }
  })
}
</script>
<template>
  <AppLayout>
    <div class="content commercial-page">
      <PageHeader :title="t(kind === 'purchase' ? 'commercialPurchaseDetail' : 'commercialSaleDetail')" :description="'Consulta el borrador y confirma por separado para actualizar el stock.'">
        <template #actions>
          <Button class="cancel-btn" @click="router.push(base)">{{ t('commercialBack') }}</Button>
          <Button class="new-btn" :disabled="commercial.submitting" @click="router.push(base + '/new')">{{ t(kind === 'purchase' ? 'commercialNewPurchase' : 'commercialNewSale') }}</Button>
        </template>
      </PageHeader>
      <CommercialConnection :loading="commercial.loading" :error="connectionError || commercial.loadError" @retry="load" />
      <template v-if="document && !commercial.loading && !commercial.loadError">
        <p v-if="!isTerminal(document)" class="review-warning" role="alert">Borrador: las existencias cambiarán cuando confirmes la operación.</p>
        <section class="panel pos-document-summary">
          <div>
            <p class="pos-reference">{{ commercialReference(kind, document.id) }}</p>
            <span class="status-pill" :class="{ 'status-danger': !isTerminal(document) }">{{ statusLabel(document.status) }}</span>
            <p>{{ formatDate(document.createdAt) }}</p>
            <p>{{ t('commercialRegisteredBy') }}: {{ labels.responsible(document.userId) }}</p>
          </div>
          <div class="pos-document-total">
            <span>{{ t('commercialTotal') }}</span>
            <strong>{{ formatMoney(document.totalMinor) }}</strong>
            <p>{{ t('posCartCount', { products: document.lines.length }) }}</p>
          </div>
        </section>
        <section class="panel pos-document-lines" :aria-label="t('commercialLines')">
          <h2>{{ t('commercialLines') }}</h2>
          <div v-for="line in document.lines" :key="line.id" class="pos-document-line">
            <div>
              <router-link :to="'/products/' + line.productId">{{ line.productName }}</router-link>
              <p v-if="line.lotId">Lote: {{ labels.lot(line.lotId) }}</p><p v-else>{{ kind === 'purchase' ? (line.receivedLotCode || 'El lote se asigna al confirmar') : 'Selección automática de lotes' }}</p><p v-if="line.receivedExpirationDate">Vencimiento: {{ line.receivedExpirationDate }}</p><p>{{ line.quantity }} unidades &#215; {{ formatMoney(line.unitAmountMinor) }}</p>
            </div>
            <strong>{{ formatMoney(line.subtotalMinor) }}</strong>
          </div>
        </section>
        <p v-if="commercial.writeBlocked" class="review-warning" role="alert">{{ commercial.writeBlocked }}</p>
        <p v-if="commercial.warning" class="review-warning" role="status">{{ commercial.warning }}</p>
        <Button v-if="document.status === 'Draft' && canConfirm" :disabled="commercial.submitting || !!commercial.writeBlocked" :loading="commercial.submitting" @click="reviewConfirmation">Confirmar {{ kind === 'purchase' ? 'compra' : 'venta' }}</Button>
        <template v-if="document.status === 'Draft' && canConfirm">
          <Button outlined :disabled="commercial.submitting" @click="router.push(base + '/' + document.id + '/edit')">Editar borrador</Button>
          <Button outlined severity="danger" :disabled="commercial.submitting || !!commercial.writeBlocked" @click="cancel">Cancelar borrador</Button>
        </template>
        <Button outlined :disabled="receiptBusy" @click="loadReceipt">Consultar comprobante interno</Button>
        <RequestState :loading="receiptBusy" :error="receiptError" @retry="loadReceipt" />
        <section v-if="receipt" class="panel">
          <h2>Comprobante interno</h2>
          <p>{{ receipt.currentCreatorName }} · {{ statusLabel(receipt.status) }} · {{ formatDate(receipt.registeredAt) }}</p>
          <p>Importe total: {{ receipt.total }}. Este documento es de uso interno.</p>
          <ResultTable :rows="receipt.items" :columns="receiptColumns" label="Líneas del comprobante" />
        </section>
        <SaleReturns v-if="kind === 'sale' && document.status === 'Confirmed'" :sale="document" />
        <Button text @click="showTechnical = true">Ver datos del registro</Button>
        <RecordDetails v-model:visible="showTechnical" :fields="{ 'Identificador de la operación': document.id, 'Identificador del responsable': document.userId, 'Fecha original': document.registeredAt, ...Object.fromEntries(document.lines.map((line, index) => ['Detalle ' + (index + 1) + ' · producto / lote', line.productId + ' / ' + (line.lotId || 'Sin lote específico')])) }" />


      </template>
      <p v-else-if="!commercial.loading && !commercial.loadError" class="panel">{{ t('commercialNotFound') }}</p>
    </div>
  </AppLayout>
</template>
