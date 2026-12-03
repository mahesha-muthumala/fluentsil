
import { GoogleGenAI } from '@google/genai'
import { z } from 'zod'

const requestSchema = z.object({
    message: z.string().trim().min(1).max(300),

    topic: z.enum([
        'daily-routine',
        'food',
        'travel',
        'work'
    ]).default('daily-routine'),

    level: z.enum([
        'beginner',
        'intermediate',
        'advanced'
    ]).default('beginner'),

    isRetry: z.boolean().default(false),

    conversationHistory: z.array(
        z.object({
            role: z.enum(['user', 'assistant']),
            content: z.string().max(500)
        }).strict()
    ).max(10).default([])
}).strict()

const topicInfo = {
    'daily-routine':
        'Talk about the learner’s usual daily routine, morning activities, work, meals, and evening activities.',
    food:
        'Talk about food, cooking, favorite meals, ingredients, and eating habits.',
    travel:
        'Talk about travel experiences, places visited, and places the learner wants to visit.',
    work:
        'Talk about work, career, skills, workplace experiences, and future goals.'
}

export default defineEventHandler(async (event) => {
    const body = await readValidatedBody(
        event,
        requestSchema.parse
    )

    const config = useRuntimeConfig()

    const ai = new GoogleGenAI({
        apiKey: config.geminiApiKey
    })

    const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',

        config: {
            responseMimeType: 'application/json',

            responseSchema: {
                type: 'OBJECT',
                properties: {
                    reply: {
                        type: 'STRING',
                        description: 'The conversational response shown to the learner.'
                    },
                    needsRetry: {
                        type: 'BOOLEAN',
                        description: 'True when the learner should repeat a corrected sentence.'
                    },
                    correctionMade: {
                        type: 'BOOLEAN',
                        description: 'True when an English mistake was corrected in this response.'
                    },
                    mistakeType: {
                        type: 'STRING',
                        enum: [
                            'past_tense',
                            'subject_verb_agreement',
                            'articles',
                            'prepositions',
                            'word_order',
                            'vocabulary',
                            'pluralization',
                            'other',
                            'none'
                        ]
                    },
                    mistakeExample: {
                        type: 'STRING',
                        description: 'A short description of the incorrect and corrected phrase.'
                    },
                    incorrectPhrase: {
                        type: 'STRING',
                        description: 'The exact incorrect phrase from the learner.'
                    },
                    correctedPhrase: {
                        type: 'STRING',
                        description: 'The corrected version of that phrase.'
                    }
                },
                required: [
                    'reply',
                    'needsRetry',
                    'correctionMade',
                    'mistakeType',
                    'mistakeExample',
                    'incorrectPhrase',
                    'correctedPhrase'
                ]
            }
        },

        contents: `
        You are Fluentsil, a friendly English speaking coach for Sinhala-speaking learners.

        Topic: ${topicInfo[body.topic]}
        Level: ${body.level}

        Previous conversation:
        ${body.conversationHistory
            .map(message =>
                `${message.role === 'user' ? 'Learner' : 'Fluentsil'}: ${message.content}`
            )
            .join('\n') || 'No previous conversation.'}

        Current learner message:
        "${body.message}"

        Is this a retry? ${body.isRetry ? 'Yes' : 'No'}

        Rules:
        - Keep replies short and conversational.
        - Use simple English appropriate for the learner's level.
        - Explain English mistakes briefly in Sinhala.
        - If the learner makes a mistake, correct the most important mistake and ask them to repeat the corrected sentence.
        - Set needsRetry to true when you ask the learner to repeat a correction.
        - When a retry is correct, praise the learner briefly, set needsRetry to false, and continue the conversation with one relevant question.
        - When a retry is still incorrect, explain the correction again and set needsRetry to true.
        - When the learner's sentence is correct and no retry is needed, continue naturally and set needsRetry to false.
        - Set correctionMade to true only when correcting an actual English mistake. Do not set it to true just because you are reviewing a retry.
        - Identify the main grammar or vocabulary mistake using the most appropriate mistakeType.
        - If there is no new mistake, use mistakeType "none", an empty mistakeExample, and empty incorrectPhrase and correctedPhrase.
        - Return only the structured response required by the schema.
        `
    })

    const result = JSON.parse(response.text ?? '{}')

    return {
        reply: result.reply ?? 'Let’s keep practising!',
        needsRetry: result.needsRetry ?? false,
        correctionMade: result.correctionMade ?? false,
        mistakeType: result.mistakeType ?? 'none',
        mistakeExample: result.mistakeExample ?? '',
        incorrectPhrase: result.incorrectPhrase ?? '',
        correctedPhrase: result.correctedPhrase ?? ''
    }
})
