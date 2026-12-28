# Gemini Minecraft Chat Bridge

## 1. Configure External Server Environment
Set these variables on your Node.js host (Render, VPS, or Termux):
- GEMINI_API_KEY=<your-key>
- GEMINI_MODEL=gemini-3.5-flash-lite
- PORT=3000

## 2. Run & Test Real Online Conversation
  cd server && npm install
  GEMINI_API_KEY="YOUR_KEY" GEMINI_MODEL="gemini-3.5-flash-lite" PORT=3000 node index.js
  curl -s -X POST http://localhost:3000/chat -H "Content-Type: application/json" -d '{"player":"Mahir","message":"Reply with ONLINE_OK"}'
