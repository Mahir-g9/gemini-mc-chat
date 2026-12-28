import { world } from "@minecraft/server";

const SERVER_URL = "http://YOUR_SERVER_HOST:3000/chat";

world.beforeEvents.chatSend.subscribe((ev) => {
  const msg = ev.message.trim();
  if (!msg.startsWith("!ai ")) return;
  ev.cancel = true;
  const sender = ev.sender;
  const prompt = msg.slice(4).trim();
  sender.sendMessage("§7[Gemini] Sending request...");

  fetch(SERVER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ player: sender.name, message: prompt })
  })
    .then(async (r) => {
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "HTTP " + r.status);
      sender.sendMessage("§a[Gemini] §f" + data.reply);
    })
    .catch((err) => {
      sender.sendMessage("§c[Gemini Error] " + err.message);
    });
});
