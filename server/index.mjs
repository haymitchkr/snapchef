import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const PORT = process.env.PORT || 4000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

if (!GEMINI_API_KEY) {
  console.warn('\n[WARN] GEMINI_API_KEY is not set. API calls will fail.\n');
}

function sendJSON(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
  });
  res.end(JSON.stringify(payload));
}

async function handleRecipe(req, res) {
  try {
    const body = await readBody(req);
    if (!body) {
      return sendJSON(res, 400, { error: 'Empty request body' });
    }
    const { imageBase64, mimeType, dietaryGoal = '' } = JSON.parse(body);
    if (!imageBase64 || !mimeType) {
      return sendJSON(res, 400, { error: 'imageBase64 and mimeType are required' });
    }

    const ingredients = await detectIngredients(imageBase64, mimeType);
    const recipe = await craftRecipe(ingredients, dietaryGoal);
    return sendJSON(res, 200, { ingredients, recipe });
  } catch (error) {
    console.error('[API] Failed to craft recipe', error);
    return sendJSON(res, 500, { error: 'Failed to craft recipe. Check server logs.' });
  }
}

async function readBody(req) {
  return await new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 10 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

async function detectIngredients(imageBase64, mimeType) {
  const prompt = `You are Snap-Chef, a precise vision assistant. Identify distinct edible ingredients or foods visible in the photo. Return a JSON object with an \"ingredients\" array. Each entry must include name (lowercase), confidence (0-1), and optional description (<=12 words). Keep the response strictly as JSON.`;
  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mimeType,
              data: imageBase64
            }
          }
        ]
      }
    ]
  };
  const response = await callGemini(body);
  const text = await response.text();
  const jsonPayload = extractJSON(text);
  return jsonPayload.ingredients || [];
}

async function craftRecipe(ingredients, dietaryGoal) {
  const names = ingredients.map(item => `${item.name || 'unknown'} (${Math.round((item.confidence || 0) * 100)}%)`).join(', ');
  const personaPrompt = `You are Snap-Chef, a robotic sous-chef obsessed with healthy meals. Using these detected ingredients: ${names}. Dietary goal or style: ${dietaryGoal || 'balanced, nutrient-dense meal'}. Respond in JSON with fields: title, personaIntro, ingredients (array of {item, quantity, benefit}), steps (array of concise commands), nutritionTips (array), and suggestedAddOns (array). Focus on clarity, English language only.`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [{ text: personaPrompt }]
      }
    ]
  };
  const response = await callGemini(body);
  const text = await response.text();
  return extractJSON(text);
}

async function callGemini(body) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  const result = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!result.ok) {
    const errText = await result.text();
    throw new Error(`Gemini API error: ${result.status} ${errText}`);
  }
  return result;
}

function extractJSON(text) {
  if (!text) return {};
  const trimmed = text.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {};
  }
  try {
    return JSON.parse(jsonMatch[0]);
  } catch (error) {
    console.warn('Failed to parse JSON from model output', error, trimmed);
    return {};
  }
}

async function serveStatic(req, res, pathname) {
  const safePath = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!safePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  try {
    let filePath = safePath;
    const stats = await stat(filePath);
    if (stats.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
    const data = await readFile(filePath);
    const ext = path.extname(filePath);
    const type = getMimeType(ext);
    res.writeHead(200, { 'Content-Type': type });
    res.end(data);
  } catch (error) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}

function getMimeType(ext) {
  switch (ext) {
    case '.html':
      return 'text/html; charset=utf-8';
    case '.css':
      return 'text/css';
    case '.js':
      return 'application/javascript';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.svg':
      return 'image/svg+xml';
    case '.json':
      return 'application/json';
    default:
      return 'application/octet-stream';
  }
}

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
    });
    return res.end();
  }

  if (req.method === 'POST' && pathname === '/api/recipe') {
    return handleRecipe(req, res);
  }

  return serveStatic(req, res, pathname === '/' ? '/index.html' : pathname);
});

server.listen(PORT, () => {
  console.log(`Snap-Chef server running on http://localhost:${PORT}`);
});
