# Fluentsil

**Fluent in English, easily with Sinhala.**

Fluentsil is an AI-powered English speaking practice application designed to help Sinhala-speaking learners improve their spoken English through interactive conversations, personalized grammar corrections, and explanations in Sinhala.

Instead of simply displaying the correct sentence, Fluentsil encourages learners to try again, helping them understand and practise their mistakes.

🌐 **Live application:** https://fluentsil.vercel.app/  
💻 **Source code:** https://github.com/mahesha-muthumala/fluentsil

## Features

- **AI-powered conversations:** Practise English through interactive conversations with an AI language coach.
- **Personalized corrections:** Detects grammar and vocabulary mistakes and provides corrected sentences.
- **Sinhala explanations:** Understand mistakes through explanations in Sinhala.
- **Retry-based learning:** Try correcting your sentence and receive feedback from the AI coach.
- **Practice topics:** Choose from daily routines, food and cooking, travel, and work and career.
- **Adjustable difficulty:** Practise at beginner, intermediate, or advanced level.
- **Progress tracking:** View practice statistics, common mistakes, recent corrections, and session history.
- **Persistent learning data:** Save learning progress locally using browser LocalStorage.
- **Voice interaction:** Use browser speech recognition to provide spoken input and speech synthesis to hear AI responses.

## Technology Stack

| Technology | Purpose |
|---|---|
| Nuxt 4 | Application framework |
| Vue 3 | Reactive user interface |
| TypeScript | Type safety |
| Tailwind CSS 4 | Styling and responsive UI |
| Google Gemini API | AI conversation and language feedback |
| Web Speech API | Speech recognition and text-to-speech |
| LocalStorage | Persistent learning progress |
| Vercel | Deployment and hosting |

## How It Works

1. The learner selects a conversation topic and English proficiency level.
2. The learner starts a practice session and speaks in English.
3. Browser speech recognition converts speech into text.
4. The application sends the learner's sentence and conversation context to the Nuxt server API.
5. The server communicates with Google Gemini to generate a conversational response and identify language mistakes.
6. When a mistake is detected, the AI coach explains the correction in Sinhala and encourages the learner to try again.
7. Practice statistics and mistake records are saved locally so learners can review their progress.

## Getting Started

### Prerequisites

- Node.js (LTS version recommended)
- npm
- A Google Gemini API key

### Installation

Clone the repository:

```bash
git clone https://github.com/mahesha-muthumala/fluentsil.git
cd fluentsil
```

Install dependencies:

```bash
npm install
```

### Environment Variables

Create a `.env` file in the project root and add your Gemini API key:

```env
NUXT_GEMINI_API_KEY=your_gemini_api_key
```

You can obtain an API key from [Google AI Studio](https://aistudio.google.com/).

**Important:** Keep your API key private. Do not commit your `.env` file to GitHub.

### Run Locally

Start the development server:

```bash
npm run dev
```

Open the local URL shown in your terminal, usually:

```text
http://localhost:3000
```

### Production Build

To build the application:

```bash
npm run build
```

## Current Limitations

- Learning progress is stored in the browser's LocalStorage and is not synchronized across devices.
- Speech recognition availability and performance depend on browser support and microphone permissions.
- The application currently uses a five-minute practice session.
- User accounts and cloud-based progress synchronization are not currently implemented.

## Future Improvements

- User authentication and cloud-based learning progress.
- More detailed learning analytics and personalized practice recommendations.
- Additional conversation scenarios and learning activities.
- Improved pronunciation and speaking feedback.

## Author

**Mahesha Muthumala**

Software Engineer

[GitHub](https://github.com/mahesha-muthumala) · [Portfolio](https://mahesha-portfolio.vercel.app/)

---

*Built to make English speaking practice more accessible and comfortable for Sinhala-speaking learners.*