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
  sinhalaExplanation: string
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
const sinhalaExplanation = ref('')
const loading = ref(false)
const waitingForRetry = ref(false)
const conversationHistory = ref<
  { role: 'user' | 'assistant'; content: string }[]
>([])
const selectedTopic = ref('daily-routine')
const selectedLevel = ref('beginner')
const sessionDuration = 5 * 60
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
  sinhalaExplanation.value = ''

  const wasRetry = waitingForRetry.value

  try {
    const response = await $fetch<GeminiResponse>('/api/chat', {
      method: 'POST',
      body: {
        message,
        isRetry: wasRetry,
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
    sinhalaExplanation.value = response.sinhalaExplanation || ''

    if (!wasRetry && response.correctionMade) {
      correctionsReceived.value++
      recordMistake(message, response)
    }

    if (wasRetry && !response.needsRetry) {
      correctionsMastered.value++
    }

    waitingForRetry.value = response.needsRetry

    // Only the English response is spoken.
    speak(response.reply)

  } catch (error) {
    console.error('Gemini error:', error)
    reply.value = 'Something went wrong. Please try again.'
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
  <div class="min-h-screen bg-slate-50 text-slate-800">
    <div class="flex min-h-screen">

      <!-- Sidebar -->
      <aside class="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        <div class="flex h-20 items-center gap-3 border-b border-slate-100 px-6">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
            F
          </div>
          <div>
            <h1 class="text-xl font-bold tracking-tight text-slate-900">Fluentsil</h1>
            <p class="text-xs text-slate-500">Your English speaking coach</p>
          </div>
        </div>

        <nav class="flex-1 space-y-2 px-4 py-6">
          <p class="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>

          <a
            href="#overview"
            class="flex items-center gap-3 rounded-xl bg-indigo-50 px-3 py-3 text-sm font-semibold text-indigo-700"
          >
            <span>◫</span>
            Dashboard
          </a>

          <a
            href="#practice"
            class="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-indigo-600"
          >
            <span>◉</span>
            Practice
          </a>

          <a
            href="#progress"
            class="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-indigo-600"
          >
            <span>▤</span>
            My Progress
          </a>
        </nav>

        <div class="m-4 rounded-2xl bg-indigo-50 p-4">
          <div class="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-white text-lg">
            ✨
          </div>
          <h3 class="text-sm font-semibold text-slate-800">Small steps, big progress</h3>
          <p class="mt-1 text-xs leading-5 text-slate-600">
            Practise a little every day and build your confidence in English.
          </p>
        </div>

        <div class="border-t border-slate-100 px-6 py-4">
          <p class="text-xs text-slate-400">Fluent in English, easily with Sinhala.</p>
        </div>
      </aside>

      <!-- Main area -->
      <main class="min-w-0 flex-1">

        <!-- Header -->
        <header class="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur sm:px-8">
          <div>
            <p class="text-xs font-medium text-slate-400">YOUR LEARNING SPACE</p>
            <h2 class="text-lg font-bold text-slate-900 sm:text-xl">Dashboard</h2>
          </div>

          <div class="flex items-center gap-3">
            <div class="hidden text-right sm:block">
              <p class="text-sm font-semibold text-slate-800">English Learner</p>
              <p class="text-xs text-slate-500">Keep practising!</p>
            </div>
            <div class="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700">
              E
            </div>
          </div>
        </header>

        <div class="mx-auto max-w-7xl space-y-8 p-5 sm:p-8">

          <!-- Welcome -->
          <section id="overview" class="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <p class="text-sm font-medium text-indigo-600">YOUR ENGLISH JOURNEY</p>
              <h1 class="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Welcome back!
              </h1>
              <p class="mt-2 text-sm text-slate-500">
                Every conversation brings you one step closer to fluency.
              </p>
            </div>

            <a
              href="#practice"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <span>＋</span>
              Start practising
            </a>
          </section>

          <!-- Stats -->
          <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div class="stat-card">
              <div class="flex items-center justify-between">
                <p class="text-sm font-medium text-slate-500">Practice sessions</p>
                <span class="stat-icon bg-indigo-50 text-indigo-600">◷</span>
              </div>
              <p class="mt-4 text-3xl font-bold text-slate-900">{{ totalSessions }}</p>
              <p class="mt-1 text-xs text-slate-400">Sessions completed</p>
            </div>

            <div class="stat-card">
              <div class="flex items-center justify-between">
                <p class="text-sm font-medium text-slate-500">Speaking attempts</p>
                <span class="stat-icon bg-sky-50 text-sky-600">◉</span>
              </div>
              <p class="mt-4 text-3xl font-bold text-slate-900">
                {{ learningData.sessions.reduce((sum, session) => sum + session.speakingAttempts, 0) }}
              </p>
              <p class="mt-1 text-xs text-slate-400">Sentences practised</p>
            </div>

            <div class="stat-card">
              <div class="flex items-center justify-between">
                <p class="text-sm font-medium text-slate-500">Corrections received</p>
                <span class="stat-icon bg-amber-50 text-amber-600">✎</span>
              </div>
              <p class="mt-4 text-3xl font-bold text-slate-900">{{ totalMistakes }}</p>
              <p class="mt-1 text-xs text-slate-400">Learning opportunities</p>
            </div>

            <div class="stat-card">
              <div class="flex items-center justify-between">
                <p class="text-sm font-medium text-slate-500">Successful retries</p>
                <span class="stat-icon bg-emerald-50 text-emerald-600">✓</span>
              </div>
              <p class="mt-4 text-3xl font-bold text-slate-900">
                {{ learningData.sessions.reduce((sum, session) => sum + session.correctionsMastered, 0) }}
              </p>
              <p class="mt-1 text-xs text-slate-400">Corrections practised successfully</p>
            </div>
          </section>

          <!-- Practice section -->
          <section id="practice" class="scroll-mt-24">
            <div class="mb-4">
              <h2 class="section-heading">Speaking practice</h2>
              <p class="section-description">
                Choose a topic, start a conversation, and let your AI coach guide you.
              </p>
            </div>

            <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div class="grid lg:grid-cols-[1fr_280px]">

                <!-- Main practice panel -->
                <div class="p-5 sm:p-8">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span class="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                        AI SPEAKING COACH
                      </span>
                      <h3 class="mt-3 text-xl font-bold text-slate-900">
                        Let's have a conversation
                      </h3>
                      <p class="mt-1 text-sm text-slate-500">
                        Speak naturally. Your coach will help you improve.
                      </p>
                    </div>

                    <div class="rounded-xl bg-slate-50 px-4 py-2 text-center">
                      <p class="text-xs font-medium text-slate-400">TIME LEFT</p>
                      <p class="font-mono text-xl font-bold text-slate-800">{{ formattedTime }}</p>
                    </div>
                  </div>

                  <!-- Topic and level -->
                  <div class="mt-7 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label for="topic" class="mb-2 block text-sm font-semibold text-slate-700">
                        Conversation topic
                      </label>
                      <select
                        id="topic"
                        v-model="selectedTopic"
                        :disabled="sessionActive"
                        class="form-select"
                      >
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
                      <label for="level" class="mb-2 block text-sm font-semibold text-slate-700">
                        Your English level
                      </label>
                      <select
                        id="level"
                        v-model="selectedLevel"
                        :disabled="sessionActive"
                        class="form-select"
                      >
                        <option
                          v-for="level in levels"
                          :key="level.id"
                          :value="level.id"
                        >
                          {{ level.name }}
                        </option>
                      </select>
                    </div>
                  </div>

                  <!-- Conversation area -->
                  <div class="mt-7 min-h-56 rounded-2xl bg-slate-50 p-5 sm:p-6">
                    <div v-if="!sessionActive && !sessionFinished" class="flex min-h-44 flex-col items-center justify-center text-center">
                      <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">
                        🎙️
                      </div>
                      <h4 class="mt-4 font-semibold text-slate-800">Ready to speak?</h4>
                      <p class="mt-1 max-w-sm text-sm leading-6 text-slate-500">
                        Start a practice session and have a real conversation with your AI English coach.
                      </p>
                    </div>

                    <div v-else-if="sessionFinished" class="flex min-h-44 flex-col items-center justify-center text-center">
                      <div class="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">
                        ✓
                      </div>
                      <h4 class="mt-4 font-semibold text-slate-800">Session completed!</h4>
                      <p class="mt-1 text-sm text-slate-500">
                        Great effort. Every practice session helps you improve.
                      </p>
                    </div>

                    <div v-else class="space-y-4">
                      <div class="flex items-center gap-2">
                        <span class="h-2 w-2 animate-pulse rounded-full bg-emerald-500"></span>
                        <span class="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                          Practice in progress
                        </span>
                      </div>

                      <div v-if="transcript" class="rounded-xl border border-slate-200 bg-white p-4">
                        <p class="mb-1 text-xs font-semibold uppercase text-slate-400">You said</p>
                        <p class="text-sm leading-6 text-slate-700">{{ transcript }}</p>
                      </div>

                      <div v-if="loading" class="rounded-xl border border-indigo-100 bg-white p-4">
                        <div class="flex items-center gap-3">
                          <span class="h-5 w-5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600"></span>
                          <p class="text-sm text-slate-500">Your coach is thinking...</p>
                        </div>
                      </div>

                      <div v-if="reply && !loading" class="rounded-xl border border-indigo-100 bg-white p-4">
                        <div class="mb-2 flex items-center gap-2">
                          <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 text-sm text-indigo-700">
                            F
                          </span>
                          <p class="text-xs font-semibold uppercase text-indigo-700">Your AI coach</p>
                        </div>
                        <p class="whitespace-pre-wrap text-sm leading-7 text-slate-700">{{ reply }}</p>
                      </div>

                      <div v-if="sinhalaExplanation" class="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                        <p class="mb-2 text-sm font-semibold text-emerald-800">
                          සිංහලෙන් පැහැදිලි කිරීම
                        </p>

                        <p class="text-sm leading-7 text-slate-700">
                          {{ sinhalaExplanation }}
                        </p>
                      </div>

                      <div v-if="waitingForRetry" class="rounded-xl border border-amber-200 bg-amber-50 p-3">
                        <p class="text-sm font-semibold text-amber-800">
                          Try saying the corrected sentence again.
                        </p>
                        <p class="mt-1 text-xs text-amber-700">
                          Your coach is waiting for your retry.
                        </p>
                      </div>
                    </div>
                  </div>

                  <!-- Controls -->
                  <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <button
                      v-if="!sessionActive"
                      type="button"
                      class="primary-button"
                      @click="startSession"
                    >
                      Start 5-minute practice
                      <span>→</span>
                    </button>

                    <template v-else>
                      <button
                        type="button"
                        class="primary-button"
                        :disabled="loading || isListening"
                        @click="startListening"
                      >
                        <span v-if="isListening" class="flex items-center gap-2">
                          <span class="h-2 w-2 animate-pulse rounded-full bg-white"></span>
                          Listening...
                        </span>
                        <span v-else>🎙️ Start speaking</span>
                      </button>

                      <button
                        type="button"
                        class="secondary-button"
                        @click="endSession"
                      >
                        End session
                      </button>
                    </template>
                  </div>

                  <p class="mt-3 text-xs text-slate-400">
                    Use Chrome or another browser that supports speech recognition. Allow microphone access when prompted.
                  </p>
                </div>

                <!-- Session sidebar -->
                <div class="border-t border-slate-200 bg-slate-50 p-5 sm:p-6 lg:border-l lg:border-t-0">
                  <h4 class="font-semibold text-slate-800">Session progress</h4>
                  <p class="mt-1 text-xs text-slate-500">Your current practice activity</p>

                  <div class="mt-6 space-y-5">
                    <div>
                      <div class="flex justify-between text-sm">
                        <span class="text-slate-500">Speaking attempts</span>
                        <span class="font-semibold text-slate-800">{{ sentencesPractised }}</span>
                      </div>
                    </div>

                    <div>
                      <div class="flex justify-between text-sm">
                        <span class="text-slate-500">Corrections</span>
                        <span class="font-semibold text-slate-800">{{ correctionsReceived }}</span>
                      </div>
                    </div>

                    <div>
                      <div class="flex justify-between text-sm">
                        <span class="text-slate-500">Successful retries</span>
                        <span class="font-semibold text-emerald-600">{{ correctionsMastered }}</span>
                      </div>
                    </div>
                  </div>

                  <div class="mt-8 rounded-xl border border-indigo-100 bg-white p-4">
                    <p class="text-sm font-semibold text-slate-800">Remember</p>
                    <p class="mt-1 text-xs leading-5 text-slate-500">
                      Making mistakes is part of learning. Focus on understanding and trying again.
                    </p>
                  </div>
                </div>
              </div>

              <!-- Session summary -->
              <div v-if="sessionFinished" class="border-t border-slate-200 bg-emerald-50/60 p-5 sm:p-6">
                <h3 class="font-bold text-slate-900">Your session summary</h3>
                <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div class="rounded-xl bg-white p-4">
                    <p class="text-xs text-slate-500">Speaking attempts</p>
                    <p class="mt-1 text-2xl font-bold text-slate-900">{{ sentencesPractised }}</p>
                  </div>
                  <div class="rounded-xl bg-white p-4">
                    <p class="text-xs text-slate-500">Corrections received</p>
                    <p class="mt-1 text-2xl font-bold text-slate-900">{{ correctionsReceived }}</p>
                  </div>
                  <div class="rounded-xl bg-white p-4">
                    <p class="text-xs text-slate-500">Successful retries</p>
                    <p class="mt-1 text-2xl font-bold text-emerald-600">{{ correctionsMastered }}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- Progress and insights -->
          <section id="progress" class="scroll-mt-24">
            <div class="mb-4">
              <h2 class="section-heading">Your learning progress</h2>
              <p class="section-description">
                Understand your common mistakes and see how your practice is progressing.
              </p>
            </div>

            <div class="grid gap-5 xl:grid-cols-2">

              <!-- Mistake insights -->
              <div class="dashboard-card">
                <div class="flex items-start justify-between">
                  <div>
                    <h3 class="font-bold text-slate-900">Mistake insights</h3>
                    <p class="mt-1 text-xs text-slate-500">Areas to focus on</p>
                  </div>
                  <span class="stat-icon bg-amber-50 text-amber-600">✦</span>
                </div>

                <div v-if="totalMistakes === 0" class="empty-state">
                  <div class="text-3xl">🌱</div>
                  <p class="mt-3 text-sm font-semibold text-slate-700">Your learning journey starts here</p>
                  <p class="mt-1 text-xs text-slate-500">
                    Your corrections will appear here as you practise.
                  </p>
                </div>

                <div v-else class="mt-6">
                  <p class="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Most common mistake
                  </p>
                  <p class="mt-2 text-2xl font-bold capitalize text-slate-900">
                    {{ mostCommonMistake.replaceAll('_', ' ') }}
                  </p>

                  <div class="mt-6 space-y-4">
                    <div
                      v-for="(count, type) in mistakeStats"
                      :key="type"
                    >
                      <div class="mb-2 flex justify-between text-sm">
                        <span class="capitalize text-slate-600">{{ String(type).replaceAll('_', ' ') }}</span>
                        <span class="font-semibold text-slate-800">{{ count }}</span>
                      </div>
                      <div class="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          class="h-full rounded-full bg-indigo-500"
                          :style="{ width: `${(count / totalMistakes) * 100}%` }"
                        ></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Recent mistakes -->
              <div class="dashboard-card">
                <div class="flex items-start justify-between">
                  <div>
                    <h3 class="font-bold text-slate-900">Recent corrections</h3>
                    <p class="mt-1 text-xs text-slate-500">Learn from your previous mistakes</p>
                  </div>
                  <span class="stat-icon bg-indigo-50 text-indigo-600">✎</span>
                </div>

                <div v-if="learningData.mistakes.length === 0" class="empty-state">
                  <div class="text-3xl">📝</div>
                  <p class="mt-3 text-sm font-semibold text-slate-700">No corrections yet</p>
                  <p class="mt-1 text-xs text-slate-500">
                    Keep practising to build your personal learning history.
                  </p>
                </div>

                <div v-else class="mt-5 space-y-4">
                  <div
                    v-for="mistake in [...learningData.mistakes].reverse().slice(0, 5)"
                    :key="mistake.id"
                    class="border-b border-slate-100 pb-4 last:border-0 last:pb-0"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium capitalize text-amber-700">
                        {{ mistake.type.replaceAll('_', ' ') }}
                      </span>
                      <span class="text-xs text-slate-400">
                        {{ new Date(mistake.date).toLocaleDateString() }}
                      </span>
                    </div>

                    <div class="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <p class="text-xs text-slate-400">Incorrect</p>
                        <p class="mt-1 break-words text-sm font-medium text-rose-600">
                          {{ mistake.incorrectPhrase }}
                        </p>
                      </div>
                      <div>
                        <p class="text-xs text-slate-400">Correct</p>
                        <p class="mt-1 break-words text-sm font-medium text-emerald-600">
                          {{ mistake.correctedPhrase }}
                        </p>
                      </div>
                    </div>

                    <p class="mt-2 text-xs text-slate-500">
                      {{ mistake.originalSentence }}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- Session history -->
          <section>
            <div class="mb-4">
              <h2 class="section-heading">Practice history</h2>
              <p class="section-description">A record of your previous speaking sessions.</p>
            </div>

            <div class="dashboard-card">
              <div v-if="learningData.sessions.length === 0" class="empty-state">
                <div class="text-3xl">📚</div>
                <p class="mt-3 text-sm font-semibold text-slate-700">No sessions recorded yet</p>
                <p class="mt-1 text-xs text-slate-500">
                  Complete your first practice session to see your history here.
                </p>
              </div>

              <div v-else class="overflow-x-auto">
                <table class="w-full min-w-[600px] text-left">
                  <thead>
                    <tr class="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                      <th class="px-3 py-3 font-semibold">Date</th>
                      <th class="px-3 py-3 font-semibold">Topic</th>
                      <th class="px-3 py-3 font-semibold">Level</th>
                      <th class="px-3 py-3 font-semibold">Attempts</th>
                      <th class="px-3 py-3 font-semibold">Corrections</th>
                      <th class="px-3 py-3 font-semibold">Successful retries</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="session in [...learningData.sessions].reverse().slice(0, 10)"
                      :key="session.id"
                      class="border-b border-slate-50 text-sm last:border-0"
                    >
                      <td class="px-3 py-4 text-slate-600">
                        {{ new Date(session.startedAt).toLocaleDateString() }}
                      </td>
                      <td class="px-3 py-4 font-medium text-slate-800">
                        {{ topics.find(topic => topic.id === session.topic)?.name || session.topic }}
                      </td>
                      <td class="px-3 py-4 capitalize text-slate-600">{{ session.level }}</td>
                      <td class="px-3 py-4 text-slate-600">{{ session.speakingAttempts }}</td>
                      <td class="px-3 py-4 text-slate-600">{{ session.correctionsReceived }}</td>
                      <td class="px-3 py-4 font-semibold text-emerald-600">
                        {{ session.correctionsMastered }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <!-- Footer -->
          <footer class="border-t border-slate-200 py-6 text-center">
            <p class="text-xs text-slate-400">
              Fluentsil · Fluent in English, easily with Sinhala.
            </p>
          </footer>

        </div>
      </main>
    </div>
  </div>
</template>