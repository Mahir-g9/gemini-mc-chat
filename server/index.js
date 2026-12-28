import express from "express";

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const sessions = new Map();

async function callGeminiWithRetry(history, attempts = 6) {
  if (!API_KEY) throw new Error("GEMINI_API_KEY is missing in server environment");
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(MODEL) + ":generateContent?key=" + encodeURIComponent(API_KEY);

  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: history })
      });
      const json = await res.json();
      if (!res.ok) throw new Error((json.error && json.error.message) || "Gemini HTTP " + res.status);
      const text = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts && json.candidates[0].content.parts[0] && json.candidates[0].content.parts[0].text;
      if (!text) throw new Error("Empty Gemini response");
      return text;
    } catch (err) {
      lastErr = err;
      if (i < attempts) await new Promise((r) => setTimeout(r, i * 600));
    }
  }
  throw lastErr;
}

app.post("/chat", async (req, res) => {
  const player = String((req.body && req.body.player) || "default");
  const message = String((req.body && req.body.message) || "").trim();
  if (!message) return res.status(400).json({ error: "Message is required" });

  const history = sessions.get(player) || [];
  history.push({ role: "user", parts: [{ text: message }] });

  try {
    const reply = await callGeminiWithRetry(history, 6);
    history.push({ role: "model", parts: [{ text: reply }] });
    sessions.set(player, history.slice(-20));
    res.json({ ok: true, model: MODEL, reply });
  } catch (err) {
    history.pop();
    res.status(502).json({ ok: false, error: "Gemini unavailable: " + err.message });
  }
});

app.listen(PORT, () => console.log("Gemini bridge listening on :" + PORT + " (" + MODEL + ")"));
