import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.PORT || 3000);
const ROOT = resolve(process.cwd());
const PUBLIC_DIR = join(ROOT, "public");
const MAX_BODY_BYTES = 100_000;
const sessions = new Map();

function loadLocalEnv() {
  return readFile(join(ROOT, ".env"), "utf8")
    .then((contents) => {
      for (const rawLine of contents.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const separator = line.indexOf("=");
        if (separator < 1) continue;
        const key = line.slice(0, separator).trim();
        const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "");
        if (!(key in process.env)) process.env[key] = value;
      }
    })
    .catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function sendError(response, statusCode, message) {
  sendJson(response, statusCode, { error: message });
}

function contentType(filePath) {
  const types = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".ico": "image/x-icon",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
  };
  return types[extname(filePath)] || "application/octet-stream";
}

async function readJson(request) {
  let received = 0;
  const chunks = [];
  for await (const chunk of request) {
    received += chunk.length;
    if (received > MAX_BODY_BYTES) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

function text(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

export function validatePlanInput(payload) {
  const topic = text(payload.topic);
  const goal = text(payload.goal);
  const level = text(payload.level, "Beginner");
  const durationWeeks = Number(payload.durationWeeks);
  const weeklyHours = Number(payload.weeklyHours);
  const allowedLevels = new Set(["Beginner", "Intermediate", "Advanced"]);

  if (topic.length < 2 || topic.length > 120) {
    throw new Error("Enter a topic between 2 and 120 characters.");
  }
  if (goal.length < 5 || goal.length > 500) {
    throw new Error("Describe your goal in 5 to 500 characters.");
  }
  if (!allowedLevels.has(level)) {
    throw new Error("Choose a valid starting level.");
  }
  if (!Number.isInteger(durationWeeks) || durationWeeks < 1 || durationWeeks > 24) {
    throw new Error("Choose a course length from 1 to 24 weeks.");
  }
  if (!Number.isInteger(weeklyHours) || weeklyHours < 1 || weeklyHours > 30) {
    throw new Error("Choose 1 to 30 study hours per week.");
  }
  return { topic, goal, level, durationWeeks, weeklyHours };
}

const planSchema = {
  type: "object",
  additionalProperties: false,
  required: ["title", "summary", "level", "estimatedHours", "outcomes", "modules", "studyTips"],
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    level: { type: "string" },
    estimatedHours: { type: "integer" },
    outcomes: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 5 },
    modules: {
      type: "array",
      minItems: 2,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "title", "description", "lessons"],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          lessons: {
            type: "array",
            minItems: 1,
            maxItems: 5,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "title", "objective", "minutes", "exercise"],
              properties: {
                id: { type: "string" },
                title: { type: "string" },
                objective: { type: "string" },
                minutes: { type: "integer" },
                exercise: { type: "string" },
              },
            },
          },
        },
      },
    },
    studyTips: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4 },
  },
};

const tutorSchema = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "quickCheck", "nextAction"],
  properties: {
    answer: { type: "string" },
    quickCheck: { type: "string" },
    nextAction: { type: "string" },
  },
};

function mockPlan({ topic, goal, level, durationWeeks, weeklyHours }) {
  const label = topic.replace(/\s+/g, " ");
  const totalHours = durationWeeks * weeklyHours;
  return {
    title: `${label}: your practical learning path`,
    summary: `A ${durationWeeks}-week, ${level.toLowerCase()}-friendly course designed to help you ${goal.replace(/[.]+$/, "")}.`,
    level,
    estimatedHours: totalHours,
    outcomes: [
      `Explain the core ideas behind ${label}.`,
      `Apply ${label} through small, deliberate practice tasks.`,
      `Create a final mini-project aligned with your goal.`,
    ],
    modules: [
      {
        id: "foundations",
        title: "1. Foundations and vocabulary",
        description: "Build the mental model before trying advanced techniques.",
        lessons: [
          { id: "welcome", title: `What is ${label}?`, objective: "Define the subject and identify where it is useful.", minutes: 30, exercise: `Write three questions you want ${label} to answer.` },
          { id: "core-ideas", title: "The core ideas", objective: "Connect the main concepts into a simple model.", minutes: 45, exercise: "Explain the model back in five sentences without looking at notes." },
        ],
      },
      {
        id: "practice",
        title: "2. Guided practice",
        description: "Turn the theory into repeatable skills.",
        lessons: [
          { id: "first-workflow", title: "Your first workflow", objective: "Follow one small end-to-end example.", minutes: 50, exercise: "Repeat the example with one meaningful change of your own." },
          { id: "debugging", title: "Mistakes and feedback", objective: "Learn to spot gaps and improve your work.", minutes: 35, exercise: "List one mistake you made, why it happened, and how you corrected it." },
        ],
      },
      {
        id: "project",
        title: "3. Capstone project",
        description: "Use your new skills in an outcome that matters to you.",
        lessons: [
          { id: "project-plan", title: "Plan the project", objective: "Choose a narrowly scoped, finishable project.", minutes: 30, exercise: `Draft a one-paragraph project brief that helps you ${goal.replace(/[.]+$/, "")}.` },
          { id: "review", title: "Review and next steps", objective: "Assess progress and make a sustainable continuation plan.", minutes: 30, exercise: "Rate each learning outcome from 1–5 and choose the lowest one for another practice cycle." },
        ],
      },
    ],
    studyTips: [
      "Study in short, repeatable sessions; consistency matters more than a perfect schedule.",
      "After each lesson, explain one idea in your own words before asking the tutor a question.",
      "Keep a tiny learning log: what clicked, what was confusing, and what you will try next.",
    ],
  };
}

function mockTutor(message, lesson) {
  const lessonName = lesson?.title || "the current lesson";
  return {
    answer: `Let’s use ${lessonName} as the frame. You asked: “${message}”\n\nStart by separating what you already know from what you are assuming. I can then help you build the missing piece with a small example and let you try it yourself.`,
    quickCheck: "What is one part you could explain to a classmate right now?",
    nextAction: "Write a two-sentence answer, then ask me to review it.",
  };
}

export function extractResponseText(result) {
  if (typeof result.output_text === "string" && result.output_text.trim()) {
    return result.output_text;
  }
  for (const output of result.output || []) {
    for (const content of output.content || []) {
      if (typeof content.text === "string") return content.text;
    }
  }
  throw new Error("The model returned no readable text.");
}

async function requestStructuredResponse({ instructions, input, schemaName, schema }) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!apiKey || !model) {
    const error = new Error("Set OPENAI_API_KEY and OPENAI_MODEL in .env, or turn on MOCK_MODE=true.");
    error.statusCode = 503;
    throw error;
  }

  const apiResponse = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      instructions,
      input,
      text: {
        format: {
          type: "json_schema",
          name: schemaName,
          strict: true,
          schema,
        },
      },
    }),
  });

  const result = await apiResponse.json().catch(() => ({}));
  if (!apiResponse.ok) {
    const message = result?.error?.message || "The AI service could not complete that request.";
    const error = new Error(message);
    error.statusCode = apiResponse.status >= 400 && apiResponse.status < 500 ? 400 : 502;
    throw error;
  }
  try {
    return JSON.parse(extractResponseText(result));
  } catch {
    const error = new Error("The AI response was not in the expected format. Please try again.");
    error.statusCode = 502;
    throw error;
  }
}

async function createPlan(input) {
  if (process.env.MOCK_MODE === "true") return mockPlan(input);
  return requestStructuredResponse({
    schemaName: "learning_plan",
    schema: planSchema,
    instructions: [
      "You are WeEducate's curriculum designer.",
      "Create a practical, encouraging, original study plan.",
      "Match the stated level, time budget, and goal. Keep lessons short and concrete.",
      "Return only data that satisfies the supplied schema.",
    ].join(" "),
    input: `Create a learning plan for:\nTopic: ${input.topic}\nLevel: ${input.level}\nGoal: ${input.goal}\nDuration: ${input.durationWeeks} weeks\nWeekly study time: ${input.weeklyHours} hours`,
  });
}

function findLesson(plan, lessonId) {
  for (const module of plan.modules || []) {
    const lesson = module.lessons?.find((candidate) => candidate.id === lessonId);
    if (lesson) return lesson;
  }
  return null;
}

async function tutorReply(session, message, lesson) {
  if (process.env.MOCK_MODE === "true") return mockTutor(message, lesson);
  const recentConversation = session.messages.slice(-8).map((item) => `${item.role}: ${item.content}`).join("\n");
  const response = await requestStructuredResponse({
    schemaName: "tutor_reply",
    schema: tutorSchema,
    instructions: [
      "You are WeEducate's friendly, rigorous tutor.",
      "Teach through clear explanations, tiny examples, and questions that encourage independent thinking.",
      "Do not pretend to know facts you cannot support. If a topic needs a specialist, say so plainly.",
      "Keep the answer focused on the active lesson and return only data that satisfies the schema.",
    ].join(" "),
    input: `Learning plan:\n${JSON.stringify(session.plan)}\n\nActive lesson:\n${JSON.stringify(lesson)}\n\nRecent conversation:\n${recentConversation || "(none)"}\n\nLearner: ${message}`,
  });
  return response;
}

async function serveStatic(request, response) {
  const requestedPath = new URL(request.url, "http://localhost").pathname;
  const relativePath = requestedPath === "/" ? "index.html" : requestedPath.replace(/^\/+/, "");
  const filePath = normalize(join(PUBLIC_DIR, relativePath));
  if (!filePath.startsWith(`${PUBLIC_DIR}${process.platform === "win32" ? "\\" : "/"}`) && filePath !== join(PUBLIC_DIR, "index.html")) {
    return sendError(response, 403, "Forbidden");
  }
  try {
    const file = await readFile(filePath);
    response.writeHead(200, { "Content-Type": contentType(filePath) });
    response.end(file);
  } catch (error) {
    if (error.code === "ENOENT") return sendError(response, 404, "Not found");
    throw error;
  }
}

async function route(request, response) {
  const { pathname } = new URL(request.url, "http://localhost");
  if (request.method === "GET" && pathname === "/api/health") {
    return sendJson(response, 200, { ok: true, mode: process.env.MOCK_MODE === "true" ? "mock" : "openai" });
  }
  if (request.method === "POST" && pathname === "/api/plan") {
    const input = validatePlanInput(await readJson(request));
    const plan = await createPlan(input);
    const sessionId = randomUUID();
    sessions.set(sessionId, { plan, messages: [] });
    return sendJson(response, 201, { sessionId, plan });
  }
  if (request.method === "POST" && pathname === "/api/tutor") {
    const payload = await readJson(request);
    const session = sessions.get(text(payload.sessionId));
    const message = text(payload.message);
    if (!session) return sendError(response, 404, "Your learning session has expired. Create a new plan to continue.");
    if (message.length < 1 || message.length > 2_000) return sendError(response, 400, "Ask a question between 1 and 2,000 characters.");
    const lesson = findLesson(session.plan, text(payload.lessonId));
    session.messages.push({ role: "learner", content: message });
    const reply = await tutorReply(session, message, lesson);
    session.messages.push({ role: "tutor", content: reply.answer });
    return sendJson(response, 200, { reply });
  }
  if (request.method === "GET") return serveStatic(request, response);
  return sendError(response, 405, "Method not allowed");
}

export const server = createServer((request, response) => {
  route(request, response).catch((error) => {
    console.error(error);
    sendError(response, error.statusCode || 500, error.message || "Unexpected server error.");
  });
});

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  loadLocalEnv().then(() => {
    server.listen(PORT, () => {
      const mode = process.env.MOCK_MODE === "true" ? "mock mode" : "OpenAI mode";
      console.log(`WeEducate is running at http://localhost:${PORT} (${mode})`);
    });
  }).catch((error) => {
    console.error("Could not load .env", error);
    process.exitCode = 1;
  });
}
