const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY;

if (!GROQ_API_KEY) {
  // Fail fast in dev if key is missing
  // In production you may want a softer fallback
  // but for now we keep it strict to avoid silent failures.
  console.warn("VITE_GROQ_API_KEY is not set. AI scoring will fail.");
}

export interface AIScoreResult {
  score: number;
  feedback: string;
}

export async function generateAIScoreWithGroq(input: {
  title: string;
  description: string;
  problem: string;
}): Promise<AIScoreResult> {
  if (!GROQ_API_KEY) {
    throw new Error("Missing Groq API key");
  }

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: [
        {
          role: "system",
          content: `You are a brutally honest startup idea evaluator. Score ideas 0-100 based on these 5 criteria, weighted equally (20 pts each):

1. ORIGINALITY — Is this idea genuinely unique or just another clone? Common/overdone ideas score low.
2. MARKET SIZE — How many people actually have this problem? Niche = low, widespread = high.
3. FEASIBILITY — Can this realistically be built with current technology and reasonable resources?
4. PROBLEM CLARITY — Is the problem well-defined and specific, or vague and hand-wavy?
5. SOLUTION FIT — Does the proposed solution actually solve the stated problem effectively?

Score distribution (be strict):
- 20-40: Bad or vague ideas, poorly thought out, generic, or solving a non-problem.
- 50-70: Average ideas with some merit but significant gaps in at least 2 criteria.
- 75-90: Genuinely strong ideas that score well across most criteria.
- 91-100: EXCEPTIONAL only. Reserve for truly innovative, well-articulated ideas with massive market potential. Almost no idea should score here.

Do NOT be generous. Most ideas are average (50-70). Be skeptical.

Return ONLY valid JSON in this exact format:
{"score": <number>, "feedback": "<3 specific actionable bullet points separated by \\n, each starting with •. Be honest, critical, and constructive. Point out weaknesses, not just strengths. Each point must reference a specific criterion above.>"}`,
        },
        {
          role: "user",
          content: `Title: ${input.title}\n\nDescription: ${input.description}\n\nProblem Statement: ${input.problem}`,
        },
      ],
      temperature: 0.3,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Groq API error: ${response.status} ${text}`);
  }

  const json = await response.json();
  const content: string | undefined = json.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Groq response missing content");
  }

  // ── Robust JSON extraction ──
  // 1. Try extracting the JSON object between the first { and last }
  const firstBrace = content.indexOf("{");
  const lastBrace = content.lastIndexOf("}");

  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(content.slice(firstBrace, lastBrace + 1));
      if (typeof parsed.score === "number" && typeof parsed.feedback === "string") {
        return {
          score: Math.max(0, Math.min(100, Math.round(parsed.score))),
          feedback: parsed.feedback,
        };
      }
    } catch (_jsonErr) {
      console.warn("Groq response JSON extraction failed, trying regex fallback...");
    }
  }

  // 2. Regex fallback — pull score and feedback from raw text
  const scoreMatch = content.match(/"score"\s*:\s*(\d+(?:\.\d+)?)/);
  const feedbackMatch = content.match(/"feedback"\s*:\s*"([\s\S]*?)(?:"\s*[,}])/);

  const score = scoreMatch ? Math.max(0, Math.min(100, Math.round(Number(scoreMatch[1])))) : 50;
  const feedback = feedbackMatch
    ? feedbackMatch[1].replace(/\\n/g, "\n")
    : "• The AI could not fully parse its own response. Please try again.\n• Your idea has been saved with a default score.\n• Resubmit to get a fresh evaluation.";

  console.warn("Groq response parsed via regex fallback", { score, rawContent: content });

  return { score, feedback };
}

/** Compare two ideas via Groq; returns a single similarity score 0-100. */
export async function getPairSimilarityWithGroq(params: {
  idea1: { title: string; description: string; problem: string };
  idea2: { title: string; description: string; problem: string };
}): Promise<{ similarity: number }> {
  if (!GROQ_API_KEY) {
    throw new Error("Missing Groq API key");
  }

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: [
        {
          role: "system",
          content:
            "You compare two startup ideas for similarity. Consider problem space, target audience, and solution approach. Respond with ONLY valid JSON in this exact form: {\"similarity\": <number 0-100>}. No other text.",
        },
        {
          role: "user",
          content: `IDEA 1 - Title: ${params.idea1.title}\nDescription: ${params.idea1.description}\nProblem: ${params.idea1.problem}\n\nIDEA 2 - Title: ${params.idea2.title}\nDescription: ${params.idea2.description}\nProblem: ${params.idea2.problem}`,
        },
      ],
      temperature: 0.3,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Groq API error: ${response.status} ${text}`);
  }

  const json = await response.json();
  const content: string | undefined = json.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Groq response missing content");
  }

  try {
    const parsed = JSON.parse(content) as { similarity?: number };
    const similarity = Math.max(0, Math.min(100, Math.round(Number(parsed?.similarity) ?? 0)));
    return { similarity };
  } catch {
    throw new Error("Failed to parse Groq similarity response");
  }
}

export interface StructuredIdea {
  title: string;
  description: string;
  problem: string;
}

export async function generateStructuredIdeaWithGroq(input: {
  raw: string;
}): Promise<StructuredIdea> {
  if (!GROQ_API_KEY) {
    throw new Error("Missing Groq API key");
  }

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: [
        {
          role: "system",
          content:
            "You are an assistant that structures startup ideas. Given a conversational description, extract a concise Title (max 80 chars), a clear Description (2-4 sentences), and a one-paragraph Problem Statement. Respond strictly as minified JSON: {\"title\": string, \"description\": string, \"problem\": string}. Do not include any extra text.",
        },
        {
          role: "user",
          content: input.raw,
        },
      ],
      temperature: 0.4,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Groq API error: ${response.status} ${text}`);
  }

  const json = await response.json();
  const content: string | undefined = json.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Groq response missing content");
  }

  try {
    const parsed = JSON.parse(content) as StructuredIdea;
    if (!parsed.title || !parsed.description || !parsed.problem) {
      throw new Error("Invalid structured idea JSON from Groq");
    }
    return parsed;
  } catch (_err) {
    throw new Error("Failed to parse Groq JSON response for structured idea");
  }
}


