require("dotenv").config();
const express = require("express");
const cors = require("cors");
const axios = require("axios");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

// ✅ STATIC FILES SERVE (IMPORTANT FIX)
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;

// ================== KEYS ==================
const groqKeys = process.env.GROQ_KEYS ? process.env.GROQ_KEYS.split(",") : [];
const openrouterKeys = process.env.OPENROUTER_KEYS ? process.env.OPENROUTER_KEYS.split(",") : [];

let groqIndex = 0;
let orIndex = 0;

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

// 🔥 GROQ
async function callGroq(prompt) {
  if (!groqKeys.length) throw new Error("No GROQ keys");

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

// 🔥 OPENROUTER
async function callOpenRouter(prompt) {
  if (!openrouterKeys.length) throw new Error("No OpenRouter keys");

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

// 🔥 GEMINI
async function callGemini(prompt) {
  if (!process.env.GEMINI_KEY) throw new Error("No Gemini key");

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
  const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress;

  if (!checkLimit(ip)) {
    return res.json({ reply: "⚠️ Daily limit reached (20 msgs)" });
  }

  const { message } = req.body;

  if (!message) {
    return res.json({ reply: "⚠️ Message missing" });
  }

  const reply = await askAI(message);

  res.json({ reply });
});

// ================== ROOT FIX ==================
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ================== START ==================
app.listen(PORT, () => {
  console.log(`🔥 Server running on port ${PORT}`);
});