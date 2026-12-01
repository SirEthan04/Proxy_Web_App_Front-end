<script setup>
defineProps({ rows: { type: Array, required: true }, columns: { type: Array, required: true }, label: { type: String, required: true } })
</script>
<template>
  <div v-if="rows.length" class="table-scroll" role="region" :aria-label="label" tabindex="0">
    <table>
      <thead><tr><th v-for="[key, title] in columns" :key="key" scope="col">{{ title }}</th></tr></thead>
      <tbody><tr v-for="(row, index) in rows" :key="row.id || index">
        <td v-for="[key, , format] in columns" :key="key">{{ format ? format(row[key]) : row[key] ?? '—' }}</td>
      </tr></tbody>
    </table>
  </div>
  <p v-else role="status">No hay registros para esta consulta.</p>
</template>
