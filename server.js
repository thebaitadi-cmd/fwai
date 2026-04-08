require("dotenv").config();
const express = require("express");
const cors = require("cors");
const axios = require("axios");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// ================== KEYS ==================
const groqKeys = process.env.GROQ_KEYS.split(",");
const openrouterKeys = process.env.OPENROUTER_KEYS.split(",");

let groqIndex = 0;
let orIndex = 0;

function getKey(keys, indexRef) {
  const key = keys[indexRef];
  indexRef = (indexRef + 1) % keys.length;
  return key;
}

// ================== LIMIT ==================
const userLimits = {};

function checkLimit(ip) {
  const today = new Date().toDateString();

  if (!userLimits[ip]) userLimits[ip] = { date: today, count: 0 };

  if (userLimits[ip].date !== today)
    userLimits[ip] = { date: today, count: 0 };

  if (userLimits[ip].count >= 20) return false;

  userLimits[ip].count++;
  return true;
}

// ================== APIs ==================

// 🔥 GROQ (MAIN)
async function callGroq(prompt) {
  const key = groqKeys[groqIndex];
  groqIndex = (groqIndex + 1) % groqKeys.length;

  const res = await axios.post(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      model: "llama3-70b-8192",
      messages: [{ role: "user", content: prompt }]
    },
    {
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      }
    }
  );

  return res.data.choices[0].message.content;
}

// 🔥 OPENROUTER (BACKUP)
async function callOpenRouter(prompt) {
  const key = openrouterKeys[orIndex];
  orIndex = (orIndex + 1) % openrouterKeys.length;

  const res = await axios.post(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      model: "openai/gpt-3.5-turbo",
      messages: [{ role: "user", content: prompt }]
    },
    {
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      }
    }
  );

  return res.data.choices[0].message.content;
}

// 🔥 GEMINI (BACKUP)
async function callGemini(prompt) {
  const res = await axios.post(
    `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_KEY}`,
    {
      contents: [{ parts: [{ text: prompt }] }]
    }
  );

  return res.data.candidates[0].content.parts[0].text;
}

// ================== AI ENGINE ==================
async function askAI(prompt) {
  try {
    console.log("➡️ Groq");
    return await callGroq(prompt);
  } catch (e) {
    console.log("❌ Groq failed");
  }

  try {
    console.log("➡️ OpenRouter");
    return await callOpenRouter(prompt);
  } catch (e) {
    console.log("❌ OpenRouter failed");
  }

  try {
    console.log("➡️ Gemini");
    return await callGemini(prompt);
  } catch (e) {
    console.log("❌ Gemini failed");
  }

  return "⚠️ All AI services busy. Try later.";
}

// ================== API ==================
app.post("/api", async (req, res) => {
  const ip = req.ip;

  if (!checkLimit(ip)) {
    return res.json({ reply: "⚠️ Daily limit reached (20 msgs)" });
  }

  const { message } = req.body;

  const reply = await askAI(message);

  res.json({ reply });
});

// ================== TEST ==================
app.get("/", (req, res) => {
  res.send("🔥 AI Server Running");
});

app.listen(PORT, () => {
  console.log(`🔥 Server running http://localhost:${PORT}`);
});