<script setup>
import { computed, reactive, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import { useConfirm } from 'primevue/useconfirm'
import RequestState from '../../../shared/presentation/components/RequestState.vue'
import { useProductsStore } from '../../application/inventory.js'
import { inventoryError } from '../../infrastructure/inventory-api.js'
import { useAuthStore } from '../../../iam/application/auth.js'
import { PERMISSIONS } from '../../../iam/domain/permissions.js'
import { sessionRevision } from '../../../iam/infrastructure/session.js'

const store = useProductsStore()
const auth = useAuthStore()
const confirm = useConfirm()
const admin = computed(() => auth.can(PERMISSIONS.CATEGORIES_WRITE))
const selected = ref(null)
const category = computed(() => store.categoryDetail?.id === selected.value ? store.categoryDetail : null)
const inUse = computed(() => store.products.some(product => product.categoryId === selected.value))
const draft = reactive({ name: '', description: '' })
const creation = reactive({ name: '', description: '' })
const message = ref('')
const error = ref(null)
let selection = 0

function closeDetail() {
  selection++
  selected.value = null
  error.value = null
  message.value = ''
}

async function openDetail(id) {
  const revision = sessionRevision()
  const request = ++selection
  selected.value = id
  error.value = null
  message.value = ''
  try {
    await store.loadCategory(id)
    if (revision !== sessionRevision() || selection !== request || !category.value) return
    Object.assign(draft, { name: category.value.name, description: category.value.description ?? '' })
  } catch { /* Detail errors are shown separately. */ }
}

async function save(action, success, done) {
  if (!admin.value || store.saving) return
  const revision = sessionRevision()
  const request = selection
  error.value = null
  message.value = ''
  try {
    await action()
    if (revision !== sessionRevision() || selection !== request) return
    done?.()
    message.value = success
  } catch (failure) {
    if (revision === sessionRevision() && selection === request) error.value = inventoryError(failure)
  }
}

function confirmChange(deleting = false) {
  const row = category.value
  const action = deleting ? 'Eliminar' : row.active ? 'Desactivar' : 'Reactivar'
  const revision = sessionRevision()
  const request = selection
  confirm.require({
    header: `${action} categoría`,
    message: deleting
      ? `¿Eliminar «${row.name}»? Solo se puede eliminar una categoría sin productos asociados.`
      : `¿${action} «${row.name}»? Se conservarán las asociaciones con productos.`,
    acceptLabel: action, rejectLabel: 'Cancelar', defaultFocus: 'reject',
    accept: () => {
      if (revision !== sessionRevision() || request !== selection) return
      if (deleting) return save(() => store.deleteCategory(row.id), 'Categoría eliminada.', closeDetail)
      return save(() => store.changeCategoryStatus(row.id, !row.active), 'Estado de la categoría actualizado.')
    }
  })
}
</script>

<template>
  <details class="panel inventory-categories">
    <summary>Categorías</summary>
    <RequestState :loading="store.categoryList.loading" :error="store.categoryList.error" @retry="store.loadCategories().catch(() => {})" />
    <p v-if="!store.categoryList.loading && !store.categoryList.error && !store.categories.length">No hay categorías registradas.</p>
    <ul v-if="store.categories.length" class="category-list">
      <li v-for="row in store.categories" :key="row.id">
        <strong>{{ row.name }}</strong>
        <span>{{ row.active ? 'Activa' : 'Inactiva' }}</span>
        <Button text :disabled="store.saving" :aria-label="'Ver categoría ' + row.name" @click="openDetail(row.id)">Ver detalle</Button>
      </li>
    </ul>

    <section v-if="selected" class="panel">
      <div class="section-heading">
        <h2>Detalle de categoría</h2>
        <Button text :disabled="store.saving" @click="closeDetail">Cerrar detalle</Button>
      </div>
      <RequestState :loading="store.categoryLookup.loading" :error="store.categoryLookup.error" @retry="openDetail(selected)" />
      <template v-if="category && !store.categoryLookup.loading && !store.categoryLookup.error">
        <p><strong>{{ category.name }}</strong> · {{ category.active ? 'Activa' : 'Inactiva' }}</p>
        <p>{{ category.description || 'Sin descripción.' }}</p>
        <form v-if="admin" class="form-grid" @submit.prevent="save(() => store.updateCategory(category.id, draft.name, draft.description), 'Categoría actualizada.')">
          <div class="field"><label for="category-edit-name">Nombre</label><InputText id="category-edit-name" v-model="draft.name" maxlength="100" required :disabled="store.saving" /></div>
          <div class="field"><label for="category-edit-description">Descripción</label><InputText id="category-edit-description" v-model="draft.description" maxlength="255" :disabled="store.saving" /></div>
          <div class="form-actions">
            <Button type="submit" :loading="store.saving">Guardar categoría</Button>
            <Button type="button" severity="secondary" outlined :disabled="store.saving" @click="confirmChange()">{{ category.active ? 'Desactivar categoría' : 'Reactivar categoría' }}</Button>
            <Button type="button" severity="danger" outlined :disabled="store.saving || inUse || store.loading || !!store.loadError" @click="confirmChange(true)">Eliminar categoría</Button>
          </div>
          <p v-if="inUse" class="span-2">Esta categoría tiene productos asociados. Puedes desactivarla.</p>
        </form>
      </template>
    </section>

    <form v-if="admin" class="form-grid" @submit.prevent="save(() => store.addCategory(creation.name, creation.description), 'Categoría registrada.', () => Object.assign(creation, { name: '', description: '' }))">
      <h2 class="span-2">Registrar categoría</h2>
      <div class="field"><label for="category-name">Nombre</label><InputText id="category-name" v-model="creation.name" maxlength="100" required :disabled="store.saving" /></div>
      <div class="field"><label for="category-description">Descripción</label><InputText id="category-description" v-model="creation.description" maxlength="255" :disabled="store.saving" /></div>
      <div class="form-actions"><Button type="submit" :loading="store.saving">Registrar categoría</Button></div>
    </form>
    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
    <p v-if="message" role="status">{{ message }}</p>
  </details>
</template>
