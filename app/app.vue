<script setup lang="ts">
const message = ref('')
const reply = ref('')
const loading = ref(false)

async function sendMessage() {
  if (!message.value.trim()) return

  loading.value = true
  reply.value = ''

  try {
    const response = await $fetch<{ reply: string }>('/api/gemini-test', {
      method: 'POST',
      body: {
        message: message.value
      }
    })

    reply.value = response.reply
  } catch (error) {
    console.error(error)
    reply.value = 'Something went wrong.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main>
    <h1>Fluentsil</h1>
    <p>Fluent in English, easily with Sinhala.</p>

    <input
      v-model="message"
      placeholder="Say something in English..."
    />

    <button @click="sendMessage" :disabled="loading">
      {{ loading ? 'Thinking...' : 'Send' }}
    </button>

    <p v-if="reply">
      <strong>Fluentsil:</strong> {{ reply }}
    </p>
  </main>
</template>