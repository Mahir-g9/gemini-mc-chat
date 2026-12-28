import { world, system } from "@minecraft/server";

const SERVER_URL = "http://YOUR_SERVER_HOST:3000/chat";
const AI_TAG = "gemini_bot";

function ensureBotExists(player) {
  system.run(() => {
    const dim = player.dimension;
    const existing = dim.getEntities({ tags: [AI_TAG] });
    if (existing.length === 0) {
      const bot = dim.spawnEntity("minecraft:npc", player.location);
      bot.addTag(AI_TAG);
      bot.nameTag = "Gemini";
    }
  });
}

function isFlatAt(dim, cx, y, cz, radius = 1) {
  const baseBlock = dim.getBlock({ x: cx, y, z: cz });
  if (!baseBlock || baseBlock.isAir || baseBlock.isLiquid) return false;

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const ground = dim.getBlock({ x: cx + dx, y, z: cz + dz });
      const head = dim.getBlock({ x: cx + dx, y: y + 1, z: cz + dz });
      const above = dim.getBlock({ x: cx + dx, y: y + 2, z: cz + dz });
      if (!ground || ground.isAir || ground.isLiquid) return false;
      if (!head || !above || !head.isAir || !above.isAir) return false;
    }
  }
  return true;
}

function findNearestFlatSpot(dim, origin, scanRadius = 6) {
  const ox = Math.floor(origin.x);
  const oy = Math.floor(origin.y) - 1;
  const oz = Math.floor(origin.z);

  for (let r = 0; r <= scanRadius; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dy = -2; dy <= 2; dy++) {
          const x = ox + dx;
          const y = oy + dy;
          const z = oz + dz;
          if (isFlatAt(dim, x, y, z, 1)) {
            return { x: x + 0.5, y: y + 1, z: z + 0.5, groundY: y };
          }
        }
      }
    }
  }
  return null;
}

function placeBotOnFlatGround(player) {
  system.run(() => {
    const dim = player.dimension;
    const bots = dim.getEntities({ tags: [AI_TAG] });
    const bot = bots[0];
    if (!bot) {
      player.sendMessage("§c[Gemini] Spawn the Gemini NPC first with !ai hello.");
      return;
    }

    const spot = findNearestFlatSpot(dim, bot.location, 6);
    if (!spot) {
      player.sendMessage("§e[Gemini] No flat 3x3 area found within 6 blocks.");
      return;
    }

    const x = Math.floor(spot.x);
    const z = Math.floor(spot.z);
    const y = spot.groundY;

    dim.runCommand("fill " + (x - 1) + " " + (y + 1) + " " + (z - 1) + " " + (x + 1) + " " + (y + 3) + " " + (z + 1) + " air");
    dim.runCommand("fill " + (x - 1) + " " + y + " " + (z - 1) + " " + (x + 1) + " " + y + " " + (z + 1) + " smooth_stone");
    dim.runCommand("tp @e[tag=" + AI_TAG + ",c=1] " + spot.x + " " + spot.y + " " + spot.z);

    player.sendMessage("§a[Gemini] Flat spot ready at " + x + ", " + spot.y + ", " + z + ".");
  });
}

const chatEvents = world.beforeEvents?.chatSend ?? world.afterEvents?.chatSend;
if (!chatEvents) { console.warn("[Gemini] No chatSend event available"); }
else chatEvents.subscribe((ev) => {
  const msg = ev.message.trim();
  const sender = ev.sender;

  if (msg === "!aiflat") {
    if (ev.cancel !== undefined) ev.cancel = true;
    placeBotOnFlatGround(sender);
    return;
  }

  if (!msg.startsWith("!ai ")) return;
  if (ev.cancel !== undefined) ev.cancel = true;
  ensureBotExists(sender);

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


if (system.beforeEvents?.startup?.subscribe) {
  system.beforeEvents.startup.subscribe((ev) => {
    const reg = ev.customCommandRegistry;
    if (!reg) return;
    reg.registerCommand(
      { name: "gemini:aiflat", description: "Place Gemini bot on flat ground", permissionLevel: 0 },
      (origin) => {
        const sender = origin?.sourceEntity;
        if (sender && typeof placeBotOnFlatGround === "function") placeBotOnFlatGround(sender);
        return { status: 0 };
      }
    );
    reg.registerCommand(
      {
        name: "gemini:ai",
        description: "Send a prompt to Gemini",
        permissionLevel: 0,
        mandatoryParameters: [{ name: "prompt", type: "String" }],
      },
      (origin, prompt) => {
        const sender = origin?.sourceEntity;
        const text = String(prompt ?? "").trim();
        if (!sender || !text) return { status: 0 };
        if (typeof ensureBotExists === "function") ensureBotExists(sender);
        sender.sendMessage("§7[Gemini] Sending request...");
        if (typeof SERVER_URL !== "undefined" && typeof fetch === "function") {
          fetch(SERVER_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ player: sender.name, message: text }),
          })
            .then(async (r) => {
              const d = await r.json();
              if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
              sender.sendMessage("§a[Gemini] §f" + d.reply);
            })
            .catch((e) => sender.sendMessage("§c[Gemini Error] " + e.message));
        }
        return { status: 0 };
      }
    );
  });
}

// GEMINI_MULTI_CMD_START
const GEMINI_PREFIXES = ["!", "."];
const GEMINI_ALIASES = ["ai", "gemini", "gemini:ai"];

function handleGeminiPrompt(sender, rawText) {
  const text = String(rawText ?? "").trim();
  if (!sender || !text) return;
  if (typeof ensureBotExists === "function") ensureBotExists(sender);
  sender.sendMessage("§7[Gemini] Sending request...");
  if (typeof SERVER_URL !== "undefined" && typeof fetch === "function") {
    fetch(SERVER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ player: sender.name, message: text }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
        sender.sendMessage("§a[Gemini] §f" + d.reply);
      })
      .catch((e) => sender.sendMessage("§c[Gemini Error] " + e.message));
  }
}

function parseGeminiPrefix(msg) {
  const t = String(msg ?? "").trim();
  for (const p of GEMINI_PREFIXES) {
    if (!t.startsWith(p)) continue;
    const rest = t.slice(p.length);
    for (const name of ["gemini:ai", "gemini", "ai"]) {
      if (rest === name) return "";
      if (rest.startsWith(name + " ")) return rest.slice(name.length + 1).trim();
    }
  }
  return null;
}

if (system.beforeEvents?.startup?.subscribe) {
  system.beforeEvents.startup.subscribe((ev) => {
    const reg = ev.customCommandRegistry;
    if (!reg) return;
    for (const name of GEMINI_ALIASES) {
      reg.registerCommand(
        {
          name,
          description: "Ask Gemini AI",
          permissionLevel: 0,
          mandatoryParameters: [{ name: "prompt", type: "String" }],
        },
        (origin, prompt) => {
          handleGeminiPrompt(origin?.sourceEntity, prompt);
          return { status: 0 };
        }
      );
    }
    reg.registerCommand(
      { name: "gemini:aiflat", description: "Place Gemini bot on flat ground", permissionLevel: 0 },
      (origin) => {
        const sender = origin?.sourceEntity;
        if (sender && typeof placeBotOnFlatGround === "function") placeBotOnFlatGround(sender);
        return { status: 0 };
      }
    );
  });
}

const beforeChat = world.beforeEvents?.chatSend;
if (beforeChat?.subscribe) {
  beforeChat.subscribe((ev) => {
    const prompt = parseGeminiPrefix(ev.message);
    if (prompt === null) return;
    if (ev.cancel !== undefined) ev.cancel = true;
    system.run(() => handleGeminiPrompt(ev.sender, prompt || "hi"));
  });
}
// GEMINI_MULTI_CMD_END
