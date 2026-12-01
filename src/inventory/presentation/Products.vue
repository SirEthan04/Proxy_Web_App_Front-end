<script setup>
import './inventory.css'
import { computed, onMounted, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import InventoryCategories from './components/InventoryCategories.vue'
import AppLayout from '../../shared/presentation/layouts/AppLayout.vue'
import PageHeader from '../../shared/presentation/components/PageHeader.vue'
import RequestState from '../../shared/presentation/components/RequestState.vue'
import NavIcon from '../../shared/presentation/components/NavIcon.vue'
import { formatSoles } from '../../shared/presentation/utils/currency.js'
import { formatQuantity, normalizeText } from '../../shared/presentation/utils/presentation.js'
import { sortProducts } from './product-order.js'
import { useAuthStore } from '../../iam/application/auth.js'
import { PERMISSIONS } from '../../iam/domain/permissions.js'
import { t, translateValue, locale } from '../../i18n.js'
import { useProductsStore } from '../application/inventory.js'

const store = useProductsStore()
const auth = useAuthStore()
const search = ref('')
const selectedCategory = ref('')
const stockFilter = ref('all')
const activityFilter = ref('all')
const sortBy = ref('name')
const sortDirection = ref('asc')
const lowStockIds = computed(() => new Set(store.lowStockIds))
const dataReady = computed(() => store.products.length > 0 || (!store.loading && !store.loadError))

function clearFilters() {
  search.value = ''
  selectedCategory.value = ''
  stockFilter.value = 'all'
  activityFilter.value = 'all'
  sortBy.value = 'name'
  sortDirection.value = 'asc'
}

function stockLabel(product) {
  if (product.stock === 0) return 'Sin stock'
  return product.stock <= product.minimumStock ? 'Stock bajo' : 'Disponible'
}

const filteredProducts = computed(() => {
  const query = normalizeText(search.value)
  const filtered = store.products.filter(product => {
    const matchesSearch = [product.id, product.name, product.category].some(value => normalizeText(value).includes(query))
    const matchesCategory = !selectedCategory.value || product.categoryId === selectedCategory.value
    const matchesActivity = activityFilter.value === 'all' || product.active === (activityFilter.value === 'active')
    const matchesStock = stockFilter.value === 'all'
      || (stockFilter.value === 'reposicion' ? lowStockIds.value.has(product.id) : stockLabel(product) === stockFilter.value)
    return matchesSearch && matchesCategory && matchesActivity && matchesStock
  })
  return sortProducts(filtered, sortBy.value, sortDirection.value, locale.value)
})

const loadLowStock = () => store.loadLowStock().catch(() => {})
const loadData = () => Promise.allSettled([store.loadProducts(), loadLowStock()])
onMounted(loadData)
</script>

<template>
  <AppLayout>
    <div class="content inventory-page">
      <PageHeader :title="t('products')" :description="t('productsSubtitle')">
        <template #actions>
          <Button class="cancel-btn" :disabled="store.loading" @click="loadData">{{ t('refreshData') }}</Button>
          <Button v-if="auth.can(PERMISSIONS.PRODUCTS_CREATE)" class="new-btn" @click="$router.push('/products/new')"><NavIcon name="plus" />{{ t('addProduct') }}</Button>
        </template>
      </PageHeader>
      <InventoryCategories />
      <section class="panel inventory-filters">
        <div class="field search-field"><label for="product-search">{{ t('searchProduct') }}</label><InputText id="product-search" v-model="search" type="search" :placeholder="t('searchByAvailableFields')" /></div>
        <div class="field">
          <label for="product-category">{{ t('category') }}</label>
          <select id="product-category" v-model="selectedCategory">
            <option value="">{{ t('allCategories') }}</option>
            <option v-for="category in store.categories" :key="category.id" :value="category.id">{{ category.name }}{{ category.active ? '' : ' (inactiva)' }}</option>
          </select>
        </div>
        <div class="field">
          <label for="catalog-status">Estado en catálogo</label>
          <select id="catalog-status" v-model="activityFilter"><option value="all">Todos</option><option value="active">Activo</option><option value="inactive">Inactivo</option></select>
        </div>
        <div class="field">
          <label for="stock-filter">{{ t('stockStatus') }}</label>
          <select id="stock-filter" v-model="stockFilter">
            <option value="all">{{ t('allStockStatuses') }}</option><option>Disponible</option><option value="Stock bajo">{{ t('lowStock') }}</option><option value="Sin stock">{{ t('outOfStock') }}</option>
            <option value="reposicion" :disabled="store.lowStock.loading || !!store.lowStock.error">En el mínimo o por debajo</option>
          </select>
        </div>
        <div class="field"><label for="product-sort">{{ t('sortBy') }}</label><select id="product-sort" v-model="sortBy"><option value="id">{{ t('id') }}</option><option value="name">{{ t('name') }}</option><option value="category">{{ t('category') }}</option><option value="price">{{ t('price') }}</option><option value="stock">{{ t('quantity') }}</option></select></div>
        <div class="filter-actions"><Button id="sort-direction" severity="secondary" outlined @click="sortDirection = sortDirection === 'asc' ? 'desc' : 'asc'">{{ t(sortDirection === 'asc' ? 'ascending' : 'descending') }}</Button><Button id="clear-filters" severity="secondary" text @click="clearFilters">{{ t('clearFilters') }}</Button></div>
      </section>
      <RequestState :loading="store.loading" :error="store.loadError" @retry="loadData" />
      <RequestState v-if="store.lowStock.error || stockFilter === 'reposicion'" :loading="store.lowStock.loading" :error="store.lowStock.error ? 'No se pudo consultar la lista de reposición.' : null" @retry="loadLowStock" />
      <p v-if="dataReady" class="results-summary" aria-live="polite">{{ t('filteredProductCount', { count: filteredProducts.length, total: store.products.length }) }}</p>
      <div v-if="dataReady" class="table-scroll products-desktop" role="region" :aria-label="t('products')" tabindex="0">
        <table>
          <thead><tr><th scope="col">{{ t('catalogRowNumber') }}</th><th scope="col">{{ t('product') }}</th><th scope="col">{{ t('category') }}</th><th scope="col">{{ t('price') }}</th><th scope="col">{{ t('stock') }}</th><th scope="col">Estado en catálogo</th><th scope="col">{{ t('actions') }}</th></tr></thead>
          <tbody>
            <tr v-for="(product, index) in filteredProducts" :key="product.id">
              <td class="catalog-row-number">{{ index + 1 }}</td>
              <td><span class="name-truncate" :title="product.name">{{ product.name }}</span></td>
              <td>{{ translateValue(product.category) || t('notAvailable') }}</td>
              <td>{{ formatSoles(product.salePrice) }}</td>
              <td class="quantity-cell">{{ formatQuantity(product.stock) }} · {{ stockLabel(product) }}<small class="cell-secondary">Mínimo: {{ formatQuantity(product.minimumStock) }}</small></td>
              <td><span class="status-pill">{{ product.active ? 'Activo' : 'Inactivo' }}</span></td>
              <td class="product-actions"><Button severity="secondary" outlined @click="$router.push('/products/' + product.id)">{{ t('viewProduct') }}</Button></td>
            </tr>
            <tr v-if="!filteredProducts.length"><td colspan="7" class="empty">{{ t(store.products.length ? 'noMatchingProducts' : 'noProducts') }}</td></tr>
          </tbody>
        </table>
      </div>
      <div v-if="dataReady" class="products-mobile">
        <article v-for="(product, index) in filteredProducts" :key="product.id" class="panel product-mobile-card">
          <h2><span class="catalog-row-number">{{ t('catalogRowNumber') }} {{ index + 1 }}</span> — {{ product.name }}</h2>
          <p>{{ translateValue(product.category) || t('notAvailable') }} · {{ formatSoles(product.salePrice) }}</p>
          <p><strong>{{ t('stock') }}:</strong> {{ formatQuantity(product.stock) }} · {{ stockLabel(product) }} · Mínimo: {{ formatQuantity(product.minimumStock) }}</p>
          <p><span class="status-pill">{{ product.active ? 'Activo' : 'Inactivo' }}</span></p>
          <Button severity="secondary" outlined @click="$router.push('/products/' + product.id)">{{ t('viewProduct') }}</Button>
        </article>
        <p v-if="!filteredProducts.length" class="panel empty">{{ t(store.products.length ? 'noMatchingProducts' : 'noProducts') }}</p>
      </div>
    </div>
  </AppLayout>
</template>
