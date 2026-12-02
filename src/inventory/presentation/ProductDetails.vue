<script setup>
import './inventory.css'
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import { t, translateValue } from '../../i18n.js'
import { formatSoles } from '../../shared/presentation/utils/currency.js'
import { formatQuantity } from '../../shared/presentation/utils/presentation.js'
import { useAuthStore } from '../../iam/application/auth.js'
import { PERMISSIONS } from '../../iam/domain/permissions.js'
import { useProductsStore } from '../application/inventory.js'
import AppLayout from '../../shared/presentation/layouts/AppLayout.vue'
import PageHeader from '../../shared/presentation/components/PageHeader.vue'
import RequestState from '../../shared/presentation/components/RequestState.vue'
import StockCard from './components/StockCard.vue'
const route = useRoute()
const router = useRouter()
const products = useProductsStore()
const auth = useAuthStore()
const id = computed(() => String(route.params.id))
const product = computed(() => products.productDetail?.id === id.value ? products.productDetail : null)
const loadLots = () => products.loadLots(id.value).catch(() => {})
const loadData = () => Promise.allSettled([products.loadProduct(id.value), loadLots(), products.loadCategories()])
watch(id, loadData, { immediate: true })
</script>
<template>
  <AppLayout>
    <div class="content inventory-page">
      <PageHeader :title="t('productDetails')" :description="t('productDetailsHint')">
        <template #actions>
          <Button class="cancel-btn" @click="router.push('/products')">{{ t('backToProducts') }}</Button>
          <Button v-if="product && !products.detail.error && auth.can(PERMISSIONS.PRODUCTS_EDIT)" @click="router.push('/products/edit/' + product.id)">{{ t('editProduct') }}</Button>
        </template>
      </PageHeader>
      <RequestState :loading="products.detail.loading" :error="products.detail.error" @retry="loadData" />
      <RequestState :loading="products.categoryList.loading" :error="products.categoryList.error" @retry="products.loadCategories().catch(() => {})" />
      <section v-if="product && !products.detail.error" class="panel">
        <div class="section-heading">
          <h2>{{ product.name }}</h2>
          <Button severity="secondary" outlined @click="loadData">{{ t('refreshData') }}</Button>
        </div>
        <dl class="product-detail-grid">
          <div>
            <dt>{{ t('technicalProductId') }}</dt>
            <dd>{{ product.id }}</dd>
          </div>
          <div>
            <dt>{{ t('category') }}</dt>
            <dd>{{ translateValue(product.category) || t('notAvailable') }}</dd>
          </div>
          <div>
            <dt>{{ t('price') }}</dt>
            <dd>{{ formatSoles(product.price) }}</dd>
          </div>
          <div>
            <dt>{{ t('stock') }}</dt>
            <dd>{{ formatQuantity(product.stock) }}</dd>
          </div>
          <div>
            <dt>{{ t('status') }}</dt>
            <dd>{{ product.active ? 'Activo' : 'Inactivo' }}</dd>
          </div>
          <div>
            <dt>Stock mínimo</dt>
            <dd>{{ formatQuantity(product.minimumStock) }}</dd>
          </div>
        </dl>
      </section>
      <section v-if="product && !products.detail.error" class="panel">
        <h2>Lotes</h2>
        <RequestState :loading="products.lotList.loading" :error="products.lotList.error" @retry="loadLots" />
        <div v-if="products.lotList.id === id && products.lots.length" class="table-scroll" role="region" aria-label="Lotes del producto" tabindex="0">
          <table>
            <thead><tr><th scope="col">Código de lote</th><th scope="col">Cantidad disponible</th><th scope="col">{{ t('expirationDate') }}</th></tr></thead>
            <tbody>
              <tr v-for="lot in products.lots" :key="lot.id">
                <td>{{ lot.lotCode }}</td><td>{{ formatQuantity(lot.quantityAvailable) }}</td><td>{{ lot.expirationDate || 'Sin fecha de vencimiento' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else-if="!products.lotList.loading && !products.lotList.error">No hay lotes registrados.</p>
      </section>
      <StockCard v-if="product && !products.detail.error" :product-id="product.id" />
    </div>
  </AppLayout>
</template>
