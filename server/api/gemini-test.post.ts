import { GoogleGenAI } from '@google/genai'

export default defineEventHandler(async (event) => {
    const body = await readBody(event)

    const config = useRuntimeConfig()

    const ai = new GoogleGenAI({
        apiKey: config.geminiApiKey
    })

    const topic = body.topic || 'daily-routine'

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

    const level = body.level || 'beginner'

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
                    ],
                    description: 'The category of the English mistake. Use none if there is no mistake.'
                },
                mistakeExample: {
                    type: 'STRING',
                    description: 'A short description of the incorrect and corrected phrase. Return an empty string if there is no mistake.'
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
            required: ['reply', 'needsRetry', 'correctionMade', 'mistakeType', 'mistakeExample', 'incorrectPhrase', 'correctedPhrase']
            }
        },
        contents: `
        You are Fluentsil, a friendly English speaking coach for Sinhala-speaking learners.

        Topic: ${topicInfo[topic as keyof typeof topicInfo]}
        Level: ${level}

        Previous conversation:
        ${body.conversationHistory
        ?.map(
            (message: any) =>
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
        - Return only the structured response required by the schema.

        Mistake identification:
        - Identify the main grammar or vocabulary mistake made by the learner.
        - Use the most appropriate mistakeType from the provided categories.
        - If there is no actual English mistake, use "none".
        - If correctionMade is false, mistakeType must be "none".
        - mistakeExample should contain a short description with the incorrect and corrected phrase.
        - Do not classify a correct retry as a new mistake.
        - If mistakeType is "none", mistakeExample must be an empty string.
        - If correctionMade is false, mistakeType must be "none" and mistakeExample must be an empty string.

        Mistake phrase identification:
        - When correcting a mistake, identify the exact incorrect phrase from the learner's sentence.
        - Provide its grammatically correct replacement.
        - Return both phrases as short strings.
        - If there is no new mistake, return empty strings for incorrectPhrase and correctedPhrase.
        - Do not classify a retry as a new mistake.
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