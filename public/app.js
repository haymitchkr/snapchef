const fileInput = document.getElementById('file-input');
const dropzone = document.getElementById('dropzone');
const browseBtn = document.getElementById('browse-btn');
const sampleBtn = document.getElementById('sample-btn');
const analyzeBtn = document.getElementById('analyze-btn');
const goalInput = document.getElementById('goal-input');
const resultContainer = document.getElementById('result');
const statusValue = document.querySelector('.hero__value');
const statusCard = document.getElementById('status-card');
const modelLabel = document.getElementById('model-label');

const MODEL = 'gemini-1.5-flash';
modelLabel.textContent = MODEL;

let encodedImage = '';
let mimeType = '';

function setStatus(text, variant = 'idle') {
  statusValue.textContent = text;
  statusCard.dataset.variant = variant;
}

async function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function handleFiles(files) {
  if (!files || !files.length) return;
  const file = files[0];
  mimeType = file.type;
  setStatus(`Loaded ${file.name}`);
  fileToBase64(file)
    .then(b64 => {
      encodedImage = b64;
      dropzone.querySelector('p').textContent = file.name;
    })
    .catch(() => {
      encodedImage = '';
      setStatus('Failed to read file', 'error');
    });
}

dropzone.addEventListener('click', () => fileInput.click());

browseBtn.addEventListener('click', () => {
  fileInput.click();
});

fileInput.addEventListener('change', event => {
  handleFiles(event.target.files);
});

['dragenter', 'dragover'].forEach(eventName => {
  dropzone.addEventListener(eventName, e => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.add('dragover');
  });
});

['dragleave', 'drop'].forEach(eventName => {
  dropzone.addEventListener(eventName, e => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove('dragover');
  });
});

dropzone.addEventListener('drop', e => {
  handleFiles(e.dataTransfer.files);
});

sampleBtn.addEventListener('click', async () => {
  setStatus('Loading sample greens…', 'busy');
  const response = await fetch('/assets/sample-salad.svg');
  const blob = await response.blob();
  mimeType = blob.type;
  const reader = new FileReader();
  reader.onload = () => {
    encodedImage = reader.result.split(',')[1];
    dropzone.querySelector('p').textContent = 'Sample greens.svg';
    setStatus('Sample image ready');
  };
  reader.readAsDataURL(blob);
});

async function sendToServer() {
  if (!encodedImage) {
    setStatus('Please select an image first', 'error');
    return;
  }
  setStatus('Analyzing image…', 'busy');
  resultContainer.innerHTML = '<p>Processing…</p>';
  const payload = {
    imageBase64: encodedImage,
    mimeType,
    dietaryGoal: goalInput.value.trim()
  };

  try {
    const response = await fetch('/api/recipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      throw new Error('API error');
    }
    const data = await response.json();
    renderResult(data);
    setStatus('Snap-Chef completed the scan', 'success');
  } catch (error) {
    console.error(error);
    resultContainer.innerHTML = '<p>Failed to generate recipe. Check server logs.</p>';
    setStatus('Failed to talk to Gemini', 'error');
  }
}

function renderResult(data) {
  if (!data || !data.recipe) {
    resultContainer.innerHTML = '<p>No structured recipe returned.</p>';
    return;
  }
  const { recipe, ingredients } = data;
  const intro = recipe.personaIntro || 'Greetings, captain. Ready to cook!';
  const ingredientList = (recipe.ingredients || [])
    .map(item => `<li><strong>${item.item || 'Ingredient'}</strong> – ${item.quantity || 'to taste'} <em>${item.benefit || ''}</em></li>`) 
    .join('');
  const steps = (recipe.steps || [])
    .map(step => `<li>${step}</li>`) 
    .join('');
  const tips = (recipe.nutritionTips || [])
    .map(tip => `<li>${tip}</li>`) 
    .join('');
  const addOns = (recipe.suggestedAddOns || [])
    .map(add => `<li>${add}</li>`) 
    .join('');
  const detected = (ingredients || [])
    .map(item => `<li>${item.name || 'item'} · ${(item.confidence * 100).toFixed(0)}%</li>`) 
    .join('');

  resultContainer.innerHTML = `
    <div class="recipe-card">
      <div class="result__header">
        <p class="badge">${recipe.title || 'Healthy plate'}</p>
        <h3>${intro}</h3>
      </div>
      <div>
        <h4>Detected ingredients</h4>
        <ul class="tag-list">${detected}</ul>
      </div>
      <div>
        <h4>Ingredients & benefits</h4>
        <ul>${ingredientList}</ul>
      </div>
      <div>
        <h4>Steps</h4>
        <ol>${steps}</ol>
      </div>
      <div>
        <h4>Nutrition tips</h4>
        <ul>${tips}</ul>
      </div>
      <div>
        <h4>Suggested add-ons</h4>
        <ul>${addOns}</ul>
      </div>
    </div>
  `;
}

analyzeBtn.addEventListener('click', sendToServer);
