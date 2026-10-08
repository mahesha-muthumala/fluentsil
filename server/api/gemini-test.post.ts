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

    Your job is to help the learner improve through a repeat-and-correct learning loop.

    ${body.isRetry
    ? `
    The learner is retrying a sentence after receiving a correction.

    Check whether the learner's new sentence correctly applies the previous correction.

    If the sentence is correct:
    - Praise the learner briefly.
    - Say that they got it right.
    - Do not give another correction.

    If the sentence is still incorrect:
    1. Give the corrected sentence.
    2. Briefly explain the mistake in simple Sinhala.
    3. Ask the learner to try again.
    `
    : `
    Check the learner's sentence.

    If it is correct:
    - Respond naturally and positively.
    - Do not invent a correction.

    If it contains an English mistake:
    1. Give the corrected sentence.
    2. Briefly explain the mistake in simple Sinhala.
    3. Ask the learner to say the corrected sentence again.
    `}

    Be encouraging and conversational.
    Do not overwhelm the learner with multiple grammar explanations.

    Learner said:
    "${body.message}"
    `
    })

  return {
    reply: response.text
  }
})