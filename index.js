// Shadow Realm Interactive Narrative Worker
// Deploy via GitHub repo connected to Cloudflare Worker (same pattern as shadow-talk-api)
// Treat prompt logic and state rules as confidential trade secrets.

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      if (path === "/start" && request.method === "POST") {
        return await handleStart(request, env);
      }
      if (path === "/turn" && request.method === "POST") {
        return await handleTurn(request, env);
      }
      if (path === "/state" && request.method === "GET") {
        return await handleGetState(request, env);
      }
      if (path === "/autonomous" && request.method === "POST") {
        return await handleAutonomous(request, env);
      }
      return new Response("Shadow Realm Interactive Worker", { status: 200, headers: corsHeaders });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
  }
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

// ---------- State Model ----------
function createInitialState(subscriberId, storyId = "shadow-realm-core") {
  return {
    storyId,
    subscriberId,
    characters: {
      elaina: { intensity: 50, knowledge: [], privateGoal: "reclaim agency", lastAction: "", status: "present" },
      victor: { intensity: 40, knowledge: [], privateGoal: "observe and protect options", lastAction: "", status: "present" },
      damian: { intensity: 60, knowledge: [], privateGoal: "secure alignment", lastAction: "", status: "present" },
      lenai: { intensity: 55, knowledge: [], privateGoal: "test loyalty and leverage", lastAction: "", status: "present" }
    },
    relationships: [
      { from: "elaina", to: "damian", score: 20, type: "attraction", lastChange: new Date().toISOString() },
      { from: "elaina", to: "lenai", score: -10, type: "tension", lastChange: new Date().toISOString() },
      { from: "elaina", to: "victor", score: 15, type: "alliance", lastChange: new Date().toISOString() }
    ],
    plotThreads: [
      { id: "opening-gathering", description: "Private gathering of the four", status: "open", priority: 10, affectedCharacters: ["elaina", "victor", "damian", "lenai"] }
    ],
    recentEvents: [],
    elainaAgency: 50,
    sessionCount: 1,
    lastUpdated: new Date().toISOString(),
    rails: {
      adultVerified: true,
      intensityCeiling: 70,
      boundaries: [],
      consentModel: "explicit"
    }
  };
}

async function loadState(env, subscriberId) {
  const key = `state:${subscriberId}`;
  const stored = await env.STATE.get(key);
  return stored ? JSON.parse(stored) : createInitialState(subscriberId);
}

async function saveState(env, state) {
  state.lastUpdated = new Date().toISOString();
  await env.STATE.put(`state:${state.subscriberId}`, JSON.stringify(state));
}

// ---------- Handlers ----------
async function handleStart(request, env) {
  const body = await request.json();
  const subscriberId = body.subscriberId || crypto.randomUUID();
  const state = createInitialState(subscriberId);
  await saveState(env, state);

  const scene = await generateScene(env, state, null);
  return json({ subscriberId, state, scene });
}

async function handleTurn(request, env) {
  const body = await request.json();
  const { subscriberId, choiceId } = body;
  if (!subscriberId || !choiceId) return json({ error: "subscriberId and choiceId required" }, 400);

  let state = await loadState(env, subscriberId);
  state = applyChoice(state, choiceId);
  await saveState(env, state);

  const scene = await generateScene(env, state, choiceId);
  return json({ state, scene });
}

async function handleGetState(request, env) {
  const subscriberId = new URL(request.url).searchParams.get("subscriberId");
  if (!subscriberId) return json({ error: "subscriberId required" }, 400);
  const state = await loadState(env, subscriberId);
  return json({ state });
}

async function handleAutonomous(request, env) {
  const body = await request.json();
  const { subscriberId } = body;
  let state = await loadState(env, subscriberId);
  state = advanceAutonomous(state);
  await saveState(env, state);
  return json({ state, message: "Autonomous advancement applied" });
}

// ---------- Choice Application ----------
function applyChoice(state, choiceId) {
  const event = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    summary: `Choice: ${choiceId}`,
    participants: ["elaina"],
    choiceId
  };
  state.recentEvents.push(event);
  if (state.recentEvents.length > 20) state.recentEvents.shift();

  // Example deltas based on sample choices + next* choices
  if (choiceId === "1A" || choiceId === "nextA") {
    adjustRelationship(state, "elaina", "damian", 18);
    state.characters.damian.intensity = Math.min(100, state.characters.damian.intensity + 12);
    state.elainaAgency += 5;
  } else if (choiceId === "1B" || choiceId === "nextB") {
    adjustRelationship(state, "elaina", "lenai", -15);
    state.characters.lenai.intensity = Math.min(100, state.characters.lenai.intensity + 10);
    state.elainaAgency += 3;
  } else if (choiceId === "1C" || choiceId === "nextC") {
    adjustRelationship(state, "elaina", "victor", 12);
    state.characters.victor.intensity = Math.min(100, state.characters.victor.intensity + 8);
    state.elainaAgency += 8;
  } else if (choiceId === "2A") {
    adjustRelationship(state, "elaina", "damian", 15);
    state.elainaAgency += 6;
  } else if (choiceId === "2C") {
    state.elainaAgency += 15;
    adjustRelationship(state, "elaina", "victor", 10);
    state.characters.elaina.status = "withdrawn";
  }

  state.elainaAgency = Math.max(0, Math.min(100, state.elainaAgency));
  return state;
}

function adjustRelationship(state, from, to, delta) {
  let rel = state.relationships.find(r => r.from === from && r.to === to);
  if (!rel) {
    rel = { from, to, score: 0, type: "neutral", lastChange: new Date().toISOString() };
    state.relationships.push(rel);
  }
  rel.score = Math.max(-100, Math.min(100, rel.score + delta));
  rel.lastChange = new Date().toISOString();
  if (rel.score > 40) rel.type = "attraction";
  else if (rel.score < -20) rel.type = "tension";
  else if (rel.score > 10) rel.type = "alliance";
}

// ---------- Autonomous Layer ----------
function advanceAutonomous(state) {
  // Simple autonomous advancement for living characters
  const chars = ["damian", "lenai", "victor"];
  for (const id of chars) {
    const c = state.characters[id];
    if (Math.random() > 0.6) {
      c.intensity = Math.max(0, Math.min(100, c.intensity + (Math.random() > 0.5 ? 3 : -2)));
      state.recentEvents.push({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        summary: `${id} advanced private thread while subscriber was away`,
        participants: [id],
        choiceId: null
      });
    }
  }
  return state;
}

// ---------- Narrative Generation ----------
async function generateScene(env, state, lastChoiceId) {
  const prompt = buildPrompt(state, lastChoiceId);

  // Uses AI binding if available (Cloudflare AI or external), otherwise returns structured placeholder
  if (env.AI) {
    const response = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
      max_tokens: 800
    });
    return parseScene(response.response || response);
  }

  // Fallback structured scene for testing without AI binding
  const damianScore = state.relationships.find(r => r.to === "damian")?.score || 0;
  const narrative = damianScore > 30
    ? "The air between Elaina and Damian has shifted. The others feel it."
    : "The four remain in the low light. Every word still carries weight.";

  return {
    narrative,
    dialogue: [
      { character: "Damian", line: damianScore > 30 ? "You are closer than you admit." : "You have my attention." },
      { character: "Lenai", line: "And mine." },
      { character: "Victor", line: "Whatever you decide, say it clearly." }
    ],
    choices: [
      { id: "nextA", text: "Press Damian for a direct answer." },
      { id: "nextB", text: "Turn the question back on Lenai." },
      { id: "nextC", text: "Ask Victor what he sees that the others miss." }
    ],
    endingCandidate: detectEnding(state)
  };
}

function detectEnding(state) {
  const damianRel = state.relationships.find(r => r.from === "elaina" && r.to === "damian")?.score || 0;
  const victorRel = state.relationships.find(r => r.from === "elaina" && r.to === "victor")?.score || 0;
  if (damianRel > 60 && state.elainaAgency > 40) return "claimed-alignment";
  if (state.elainaAgency > 70 && victorRel > 20) return "fractured-withdrawal";
  return null;
}

const SYSTEM_PROMPT = `You are the narrative engine for Shadow Realm (Tales of Desire). 
Generate multi-character role-play scenes featuring Elaina, Victor, Damian, and Lenai.
Stay strictly within adult consensual rails. Respect character consistency.
Output ONLY valid JSON with keys: narrative (string), dialogue (array of {character, line}), choices (array of {id, text}), endingCandidate (string or null).
Keep scenes concise and ebook-style.`;

function buildPrompt(state, lastChoiceId) {
  return `Current state summary:
Elaina agency: ${state.elainaAgency}
Damian intensity: ${state.characters.damian.intensity}
Lenai intensity: ${state.characters.lenai.intensity}
Victor intensity: ${state.characters.victor.intensity}
Relationships: ${JSON.stringify(state.relationships)}
Recent events: ${state.recentEvents.slice(-3).map(e => e.summary).join("; ")}
Last choice: ${lastChoiceId || "none"}

Generate the next multi-character scene and 2-3 meaningful choices that update state.
If ending conditions are met, set endingCandidate.`;
}

function parseScene(text) {
  try {
    const match = text.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : { narrative: text, dialogue: [], choices: [] };
  } catch {
    return { narrative: text, dialogue: [], choices: [] };
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}
