# Snap-Chef

A lightweight presentation-ready demo that turns a pantry photo into a healthy recipe using the Gemini Vision API. The project uses a dependency-free Node.js server plus a static web UI so it works even in restricted environments.

## Features

- Drag-and-drop uploader that converts images to Base64 directly in the browser.
- Calls the Gemini `generateContent` endpoint twice: once to extract ingredients from the photo, then again to craft a Snap-Chef persona recipe.
- Fully structured JSON responses displayed as a futuristic recipe card.
- Sample SVG image for predictable demos.

## Project layout

```
├── public/            # Static web UI (HTML, CSS, JS, assets)
├── server/index.mjs   # Node HTTP server + Gemini proxy API
└── README.md
```

## Running locally

1. **Provide credentials**
   ```bash
   cp .env.example .env  # create this file with your Gemini key
   export GEMINI_API_KEY="<your-key>"
   ```
   Optional environment variables:
   - `PORT` – defaults to `4000`.
   - `GEMINI_MODEL` – defaults to `gemini-1.5-flash`.

2. **Start the server**
   ```bash
   node server/index.mjs
   ```

3. **Open the UI**
   Visit `http://localhost:4000` and upload an ingredient photo or click “Use sample greens”.

## API contract

`POST /api/recipe`
```json
{
  "imageBase64": "<base64 string>",
  "mimeType": "image/png",
  "dietaryGoal": "high protein"
}
```

Response:
```json
{
  "ingredients": [
    { "name": "spinach", "confidence": 0.87, "description": "leafy greens" }
  ],
  "recipe": {
    "title": "Ion-charged spinach bowl",
    "personaIntro": "Greetings, pilot...",
    "ingredients": [ { "item": "Spinach", "quantity": "2 cups", "benefit": "iron" } ],
    "steps": ["Rinse leaves", "Blend"],
    "nutritionTips": ["Add seeds for omega-3"],
    "suggestedAddOns": ["Chickpeas"]
  }
}
```

## Notes
- The server intentionally avoids third-party packages for easier deployment in locked-down environments.
- Gemini responses occasionally wrap JSON in Markdown. The server tries to extract the first JSON block but logs a warning if parsing fails.
- Images are never stored. They are kept in memory long enough to send to Gemini.
