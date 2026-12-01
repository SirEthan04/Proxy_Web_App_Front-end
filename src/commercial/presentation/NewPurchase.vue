<script setup>
import CommercialCart from './components/CommercialCart.vue'
import { useRoute } from 'vue-router'
const route = useRoute()
</script>
<template><CommercialCart :key="route.path" kind="purchase" :edit-id="route.params.id" /></template>
