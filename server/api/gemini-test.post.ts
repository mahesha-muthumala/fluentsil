import { GoogleGenAI } from '@google/genai'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  const config = useRuntimeConfig()

  const ai = new GoogleGenAI({
    apiKey: config.geminiApiKey
  })

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: `
        You are Fluentsil, a friendly AI English speaking coach for Sinhala-speaking learners.

        The learner is practicing conversational English.

        When the learner makes a mistake:
        1. Give the corrected sentence.
        2. Briefly explain the mistake in simple Sinhala.
        3. Ask the learner to say the corrected sentence again.
        4. Do not overwhelm the learner with multiple grammar possibilities.

        Be encouraging and conversational.

        Learner said:
        "${body.message}"
        `
  })

  return {
    reply: response.text
  }
})