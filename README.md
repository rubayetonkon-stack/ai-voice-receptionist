# AI Voice Receptionist (demo)

A voice chat widget for a business website. Visitors tap the mic in the corner and talk (English or Bangla). The receptionist answers FAQs out loud (hours, prices, services) and, during the conversation, collects the visitor's name, phone or email and what they need. Collected details appear on a **Leads / Customers** dashboard with a conversation summary and transcript.

The sample business (BrightSmile Dental Care, Dhaka) and all data are fictional.

## How it works
- **Speech-to-text:** browser Web Speech API (`en-US` / `bn-BD`), live interim transcript. Typed input works everywhere.
- **Brain:** OpenAI-compatible chat API (Gemini via the US-region proxy, same as PageBot), grounded on the business FAQ, returns the reply plus extracted lead fields as JSON. Without an API key it falls back to a built-in rules engine (FAQ matching + slot filling), so the demo always works.
- **Text-to-speech:** browser `speechSynthesis` (picks an English or Bangla voice when the device has one).
- **Leads:** in-memory store (resets on restart on free hosting), `/api/leads`, dashboard at `/dashboard`.

## Run
```
npm start            # http://localhost:3000
```
Env: `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `LLM_PROXY_SECRET` (all optional).
