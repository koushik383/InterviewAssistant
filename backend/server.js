const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Load env variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Proxy configuration
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Helper for making Gemini requests
const makeGeminiRequest = async (messages, temperature, res) => {
  if (!GEMINI_API_KEY) {
    return res.status(500).json({ success: false, error: 'Server configuration error: GEMINI_API_KEY is not set' });
  }

  try {
    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: "gemini-1.5-flash",
      generationConfig: {
        temperature: temperature
      }
    });

    // Convert messages array to Gemini format
    const systemInstruction = messages.find(m => m.role === 'system')?.content || '';
    const userPrompt = messages.find(m => m.role === 'user')?.content || '';

    const prompt = `${systemInstruction}\n\n${userPrompt}`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    return res.json({
      success: true,
      choices: [{ message: { content: responseText } }]
    });
  } catch (error) {
    console.error('Gemini API Error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to communicate with AI service.'
    });
  }
};

// Endpoints
app.post('/api/generateQuestions', async (req, res) => {
  const { messages, temperature } = req.body;
  await makeGeminiRequest(messages, temperature || 0.7, res);
});

app.post('/api/scoreAnswer', async (req, res) => {
  const { messages, temperature } = req.body;
  await makeGeminiRequest(messages, temperature || 0.3, res);
});

app.post('/api/generateSummary', async (req, res) => {
  const { messages, temperature } = req.body;
  await makeGeminiRequest(messages, temperature || 0.5, res);
});

app.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
});
