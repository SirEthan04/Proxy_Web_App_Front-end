<script setup>
import './inventory.css'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import { useConfirm } from 'primevue/useconfirm'
import AppLayout from '../../shared/presentation/layouts/AppLayout.vue'
import PageHeader from '../../shared/presentation/components/PageHeader.vue'
import RequestState from '../../shared/presentation/components/RequestState.vue'
import { useProductsStore } from '../application/inventory.js'
import { inventoryError } from '../infrastructure/inventory-api.js'
import { sessionRevision } from '../../iam/infrastructure/session.js'
import { formatSoles } from '../../shared/presentation/utils/currency.js'
import { t } from '../../i18n.js'

const route = useRoute()
const router = useRouter()
const confirm = useConfirm()
const store = useProductsStore()
const id = computed(() => String(route.params.id))
const product = computed(() => store.productDetail?.id === id.value ? store.productDetail : null)
const draft = reactive({ name: '', categoryId: '', salePrice: '', minimumStock: '' })
const conflict = ref(false)
const reviewing = ref(false)
const message = ref('')
const error = ref(null)
let loadSequence = 0
const disabled = computed(() => store.saving || store.detail.loading || !!store.detail.error || conflict.value)

async function load(preserveDraft = false) {
  const sequence = ++loadSequence
  const target = id.value
  const revision = sessionRevision()
  await Promise.allSettled([store.loadProduct(target), store.loadCategories()])
  if (sequence !== loadSequence || revision !== sessionRevision() || !product.value || store.detail.error) return
  if (!preserveDraft) {
    const { name, categoryId, salePrice, minimumStock } = product.value
    Object.assign(draft, { name, categoryId, salePrice: String(salePrice), minimumStock: String(minimumStock) })
  }
  conflict.value = false
  reviewing.value = preserveDraft
  error.value = null
}

watch(id, () => {
  conflict.value = false
  reviewing.value = false
  message.value = ''
  error.value = null
  void load()
}, { immediate: true })

async function save(action, success) {
  if (!product.value || disabled.value) return
  const target = id.value
  const revision = sessionRevision()
  message.value = ''
  error.value = null
  try {
    await action(target, product.value.version)
    if (revision === sessionRevision() && target === id.value) message.value = success
  } catch (failure) {
    if (revision !== sessionRevision() || target !== id.value) return
    if (failure.response?.status === 409) {
      conflict.value = true
      reviewing.value = false
      error.value = `No se guardó el cambio. El producto o su categoría pueden haber cambiado. ${inventoryError(failure)} Recarga y revisa los datos antes de reintentar.`
    } else error.value = inventoryError(failure)
  }
}

function confirmStatus() {
  const target = product.value
  const revision = sessionRevision()
  const action = target.active ? 'Desactivar' : 'Reactivar'
  confirm.require({
    header: `${action} producto`,
    message: `${action} «${target.name}». Se conservarán sus existencias, lotes e historial.`,
    acceptLabel: action, rejectLabel: t('cancel'), defaultFocus: 'reject',
    accept: () => {
      if (revision !== sessionRevision() || id.value !== target.id) return
      return save((id, version) => store.changeProductStatus(id, !target.active, version), 'Estado actualizado.')
    }
  })
}
</script>

<template>
  <AppLayout>
    <div class="content inventory-page">
      <PageHeader :title="t('editProduct')" :description="t('editProductSubtitle')">
        <template #actions>
          <Button severity="secondary" outlined :disabled="store.saving" @click="router.push('/products/' + id)">{{ t('cancel') }}</Button>
        </template>
      </PageHeader>
      <RequestState :loading="store.detail.loading" :error="store.detail.error" @retry="load(conflict || reviewing)" />
      <RequestState :loading="store.categoryList.loading" :error="store.categoryList.error" @retry="store.loadCategories().catch(() => {})" />
      <div v-if="product" class="panel" aria-live="polite">
        <h2>{{ product.name }}</h2>
        <p>En catálogo: {{ product.active ? 'Activo' : 'Inactivo' }} · Existencias: {{ product.stock }} · Mínimo: {{ product.minimumStock }}</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <Button v-if="conflict" severity="secondary" outlined :disabled="store.detail.loading" @click="load(true)">Recargar y revisar</Button>
        <p v-if="reviewing">Datos vigentes: {{ product.name }} · {{ product.category || t('notAvailable') }} · {{ formatSoles(product.salePrice) }} · Mínimo {{ product.minimumStock }}. Tu borrador sigue en los campos.</p>
        <p v-if="message" role="status">{{ message }}</p>
      </div>

      <template v-if="product && !store.detail.error">
        <form class="panel form-grid" @submit.prevent="save((id, version) => store.updateProduct(id, draft, version), 'Datos del producto guardados.')">
          <h2 class="span-2">Datos del producto</h2>
          <div class="field">
            <label for="edit-product-name">{{ t('name') }}</label>
            <InputText id="edit-product-name" v-model="draft.name" maxlength="150" required :disabled="disabled" />
          </div>
          <div class="field">
            <label for="edit-product-category">{{ t('category') }}</label>
            <select id="edit-product-category" v-model="draft.categoryId" required :disabled="disabled || store.categoryList.loading">
              <option value="">Selecciona una categoría activa</option>
              <option v-for="category in store.activeCategories" :key="category.id" :value="category.id">{{ category.name }}</option>
            </select>
            <small v-if="draft.categoryId && !store.activeCategories.some(category => category.id === draft.categoryId)">Elige una categoría activa para guardar los datos de catálogo.</small>
          </div>
          <div class="form-actions"><Button type="submit" :disabled="disabled || store.categoryList.loading || !store.activeCategories.length">Guardar datos</Button></div>
        </form>
        <form class="panel form-grid" @submit.prevent="save((id, version) => store.changeSalePrice(id, draft.salePrice, version), 'Precio de venta guardado.')">
          <div class="field">
            <label for="edit-product-price">Precio de venta</label>
            <InputText id="edit-product-price" v-model="draft.salePrice" type="number" min="0" max="9999999999.99" step="0.01" inputmode="decimal" required :disabled="disabled" />
          </div>
          <div class="form-actions"><Button type="submit" :disabled="disabled">Guardar precio</Button></div>
        </form>
        <form class="panel form-grid" @submit.prevent="save((id, version) => store.changeMinimumStock(id, draft.minimumStock, version), 'Stock mínimo guardado.')">
          <div class="field">
            <label for="edit-product-minimum">Stock mínimo</label>
            <InputText id="edit-product-minimum" v-model="draft.minimumStock" type="number" min="0" max="2147483647" step="1" inputmode="numeric" required :disabled="disabled" />
          </div>
          <div class="form-actions"><Button type="submit" :disabled="disabled">Guardar mínimo</Button></div>
        </form>
        <section class="panel">
          <h2>Estado en catálogo</h2>
          <Button :severity="product.active ? 'danger' : 'success'" outlined :disabled="disabled" @click="confirmStatus">{{ product.active ? 'Desactivar producto' : 'Reactivar producto' }}</Button>
        </section>
      </template>
    </div>
  </AppLayout>
</template>
