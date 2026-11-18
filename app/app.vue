<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type {
  LearningData,
  MistakeRecord,
  MistakeType,
  PracticeSession
} from '../types/learning'

type GeminiResponse = {
  reply: string
  needsRetry: boolean
  correctionMade: boolean
  mistakeType: string
  mistakeExample: string
  incorrectPhrase: string
  correctedPhrase: string
}

const transcript = ref('')
const isListening = ref(false)
const reply = ref('')
const loading = ref(false)
const waitingForRetry = ref(false)
const conversationHistory = ref<
  { role: 'user' | 'assistant'; content: string }[]
>([])
const selectedTopic = ref('daily-routine')
const selectedLevel = ref('beginner')
const sessionDuration = 1 * 60
const timeRemaining = ref(sessionDuration)
const sessionActive = ref(false)
const sessionFinished = ref(false)
const sentencesPractised = ref(0)
const correctionsReceived = ref(0)
const correctionsMastered = ref(0)

const topics = [
  {
    id: 'daily-routine',
    name: 'My Daily Routine',
    prompt: 'Talk about your usual daily routine, morning activities, work, meals, and evening activities.'
  },
  {
    id: 'food',
    name: 'Food & Cooking',
    prompt: 'Talk about your favorite foods, cooking, meals, ingredients, and eating habits.'
  },
  {
    id: 'travel',
    name: 'Travel',
    prompt: 'Talk about places you have visited, places you want to visit, and travel experiences.'
  },
  {
    id: 'work',
    name: 'Work & Career',
    prompt: 'Talk about your work, career, skills, workplace experiences, and future career goals.'
  }
]

const levels = [
  {
    id: 'beginner',
    name: 'Beginner'
  },
  {
    id: 'intermediate',
    name: 'Intermediate'
  },
  {
    id: 'advanced',
    name: 'Advanced'
  }
]

const learningData = ref<LearningData>({
  mistakes: [],
  sessions: []
})

const sessionStartedAt = ref('')

const STORAGE_KEY = 'fluentsil-learning-data-v1'

let recognition: any = null

const formattedTime = computed(() => {
  const minutes = Math.floor(timeRemaining.value / 60)
  const seconds = timeRemaining.value % 60

  return `${minutes}:${String(seconds).padStart(2, '0')}`
})

let timerInterval: ReturnType<typeof setInterval> | null = null

const totalMistakes = computed(
  () => learningData.value.mistakes.length
)

const totalSessions = computed(
  () => learningData.value.sessions.length
)

const mistakeStats = computed(() => {
  const stats: Record<string, number> = {}

  learningData.value.mistakes.forEach((mistake) => {
    stats[mistake.type] = (stats[mistake.type] || 0) + 1
  })

  return stats
})

const mostCommonMistake = computed(() => {
  const entries = Object.entries(mistakeStats.value)

  if (entries.length === 0) {
    return 'No mistakes yet'
  }

  entries.sort((a, b) => b[1] - a[1])

  const firstEntry = entries[0]

  if (!firstEntry) {
    return 'No mistakes yet'
  }

  const type = firstEntry[0]

  return type.replaceAll('_', ' ')
})

function loadLearningData() {
  try {
    const savedData = localStorage.getItem(STORAGE_KEY)

    if (savedData) {
      const parsed = JSON.parse(savedData)

      learningData.value = {
        mistakes: Array.isArray(parsed.mistakes)
          ? parsed.mistakes
          : [],
        sessions: Array.isArray(parsed.sessions)
          ? parsed.sessions
          : []
      }
    }
  } catch (error) {
    console.error('Could not load learning data:', error)
  }
}

function saveLearningData() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(learningData.value)
    )
  } catch (error) {
    console.error('Could not save learning data:', error)
  }
}

onMounted(() => {
  loadLearningData()
})

function recordMistake(
  message: string,
  response: GeminiResponse
) {
  if (
    !response.correctionMade ||
    response.mistakeType === 'none'
  ) {
    return
  }

  const mistake: MistakeRecord = {
    id: crypto.randomUUID(),
    type: response.mistakeType as MistakeType,
    example: response.mistakeExample,
    incorrectPhrase: response.incorrectPhrase,
    correctedPhrase: response.correctedPhrase,
    originalSentence: message,
    date: new Date().toISOString(),
    topic: selectedTopic.value
  }

  learningData.value.mistakes.push(mistake)

  saveLearningData()
}

function startSession() {
  if (timerInterval) clearInterval(timerInterval)

  timeRemaining.value = sessionDuration
  sessionFinished.value = false
  sessionActive.value = true
  sentencesPractised.value = 0
  correctionsReceived.value = 0
  correctionsMastered.value = 0
  conversationHistory.value = []
  waitingForRetry.value = false
  transcript.value = ''
  reply.value = ''

  sessionStartedAt.value = new Date().toISOString()

  conversationHistory.value = []
  waitingForRetry.value = false
  transcript.value = ''
  reply.value = ''

  timerInterval = setInterval(() => {
    if (timeRemaining.value > 0) {
      timeRemaining.value--
    } else {
      endSession()
    }
  }, 1000)
}

function endSession() {
  if (!sessionActive.value) return

  if (timerInterval) {
    clearInterval(timerInterval)
    timerInterval = null
  }

  savePracticeSession()

  sessionActive.value = false
  sessionFinished.value = true
  isListening.value = false

  if (recognition) {
    recognition.stop()
  }

  window.speechSynthesis?.cancel()
}

async function sendToGemini(message: string) {
  if (!sessionActive.value) return
  
  loading.value = true
  reply.value = ''
  const wasRetry = waitingForRetry.value

  try {
    const response = await $fetch<GeminiResponse>('/api/gemini-test', {
      method: 'POST',
      body: {
        message,
        isRetry: waitingForRetry.value,
        conversationHistory: conversationHistory.value,
        topic: selectedTopic.value,
        level: selectedLevel.value
      }
    })

    sentencesPractised.value++

    conversationHistory.value.push(
      {
        role: 'user',
        content: message
      },
      {
        role: 'assistant',
        content: response.reply
      }
    )

    reply.value = response.reply

    if (!wasRetry && response.correctionMade) {
      correctionsReceived.value++
      recordMistake(message, response)
    }

    if (wasRetry && !response.needsRetry) {
      correctionsMastered.value++
    }

    waitingForRetry.value = response.needsRetry
    speak(response.reply)
  } catch (error) {
    console.error('Gemini error:', error)
    reply.value = 'Something went wrong.'
  } finally {
    loading.value = false
  }
}

function startListening() {
  if (!sessionActive.value) {
    return
  }
  const SpeechRecognition =
    (window as any).SpeechRecognition || 
    (window as any).webkitSpeechRecognition

  if (!SpeechRecognition) {
    alert('Speech recognition is not supported in this browser.')
    return
  }

  recognition = new SpeechRecognition()

  recognition.lang = 'en-US'
  recognition.continuous = false
  recognition.interimResults = false

  recognition.onstart = () => {
    isListening.value = true
  }

  recognition.onresult = (event: any) => {
    const text = event.results[0][0].transcript

    transcript.value = text

    sendToGemini(text)
  }

  recognition.onerror = (event: any) => {
    console.error('Speech recognition error:', event.error)
  }

  recognition.onend = () => {
    isListening.value = false
  }

  recognition.start()
}

function speak(text: string) {
  const utterance = new SpeechSynthesisUtterance(text)

  utterance.lang = 'en-US'
  utterance.rate = 0.9

  window.speechSynthesis.speak(utterance)
}

function savePracticeSession() {
  if (!sessionStartedAt.value) return

  const session: PracticeSession = {
    id: crypto.randomUUID(),
    startedAt: sessionStartedAt.value,
    endedAt: new Date().toISOString(),
    topic: selectedTopic.value,
    level: selectedLevel.value,
    speakingAttempts: sentencesPractised.value,
    correctionsReceived: correctionsReceived.value,
    correctionsMastered: correctionsMastered.value
  }

  learningData.value.sessions.push(session)

  saveLearningData()
  sessionStartedAt.value = ''
}
</script>

<template>
  <main>
    <h1>Fluentsil</h1>

    <p>Fluent in English, easily with Sinhala.</p>

    <div class="session-timer">
      <p>Today's English Practice</p>

      <h2>{{ formattedTime }}</h2>

      <button
        v-if="!sessionActive && !sessionFinished"
        @click="startSession"
      >
        Start 5-Minute Practice
      </button>

      <p v-if="sessionFinished">
        🎉 Great work! Your practice session is complete.
      </p>

      <button v-if="sessionFinished" @click="startSession">
        Practice Again
      </button>
    </div>

    <div v-if="sessionFinished" class="session-summary">
      <h2>🎉 Practice Complete!</h2>

      <p>Great job spending time on your English today.</p>

      <div>
        <strong>{{ sentencesPractised }}</strong>
        <p>Speaking attempts</p>
      </div>

      <div>
        <strong>{{ correctionsReceived }}</strong>
        <p>Corrections received</p>
      </div>

      <div>
        <strong>{{ correctionsMastered }}</strong>
        <p>Corrections mastered</p>
      </div>

      <p>Every practice session is a step forward!</p>
    </div>

    <div>
      <label>Practice Topic</label>

      <select v-model="selectedTopic">
        <option
          v-for="topic in topics"
          :key="topic.id"
          :value="topic.id"
        >
          {{ topic.name }}
        </option>
      </select>
    </div>

    <div>
      <label>Level</label>

      <select v-model="selectedLevel">
        <option
          v-for="level in levels"
          :key="level.id"
          :value="level.id"
        >
          {{ level.name }}
        </option>
      </select>
    </div>

    <button @click="startListening" :disabled="isListening || !sessionActive">
      {{ isListening ? 'Listening...' : '🎙️ Start Speaking' }}
    </button>

    <div v-if="loading">
      <strong>Fluentsil:</strong> Thinking...
    </div>

    <div v-if="reply">
      <strong>Fluentsil:</strong>

      <p>{{ reply }}</p>
    </div>

    <div v-if="waitingForRetry">
      🎤 Your turn! Repeat the corrected sentence.
    </div>
  </main>
</template>