import { NextRequest, NextResponse } from "next/server";
import { getGeminiClient, fileToGenerativePart, runGeminiWithFallback } from "@/lib/ai-service";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { AI_COSTS, checkUserCredits, consumeAICredits } from "@/lib/credits";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "ai:coach",
      limit: 20,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const body = await req.json().catch(() => ({}));
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const { image, audio, userContext } = body || {};
    const messages = rawMessages.slice(-30);

    const gemini = getGeminiClient();
    const session = await auth();
    const authUser = session?.user ? await getAuthenticatedUser(session) : null;
    const creditCost = image || audio ? AI_COSTS.COACH_MULTIMODAL : AI_COSTS.COACH_TEXT;

    if (gemini && !authUser) {
      return NextResponse.json(
        {
          error: "Please sign in to chat with the AI Study Coach.",
          code: "AUTH_REQUIRED",
        },
        { status: 401 }
      );
    }

    if (gemini && authUser) {
      const creditCheck = await checkUserCredits(authUser._id, creditCost);
      if (!creditCheck.hasEnough) {
        return NextResponse.json(
          {
            error: `You need ${creditCost} AI Credits (balance: ${creditCheck.currentCredits}). Unlock study achievements or invite friends to earn more!`,
            code: "INSUFFICIENT_CREDITS",
            remainingCredits: creditCheck.currentCredits,
          },
          { status: 402 }
        );
      }
    }

    // If no API key is provided, return simulated coach reply
    if (!gemini) {
      const lastUserMsg = messages[messages.length - 1]?.content || "Hello!";
      return NextResponse.json({
        reply: `Hello! I'm your FocusDesk AI Study Coach. 🎓\n\nI can help you break down complex concepts, quiz you on topics, solve textbook problems from photos, and keep your focus sharp.\n\n💡 **Tip**: To enable live AI reasoning with Google Gemini, ensure your **GEMINI_API_KEY** is configured in your server environment (\`.env.local\`).\n\nRegarding: *"${lastUserMsg.slice(0, 80)}"* — Remember the Feynman Technique: try explaining this concept in simple terms without technical jargon to verify your true mastery!`,
        isDemo: true,
      });
    }

    const lastMessage = messages[messages.length - 1];
    let promptText = typeof lastMessage?.content === "string" ? lastMessage.content : "";

    if ((!promptText.trim() || promptText.includes("[Spoken Voice Question]")) && audio) {
      promptText = "Listen carefully to this student's recorded voice question. Answer it step-by-step with simple analogies, structured explanations, and actionable academic advice.";
    } else if (!promptText.trim()) {
      promptText = "Help me study this concept.";
    }

    let contentParts: any[] = [promptText];

    if (image && image.base64 && image.mimeType) {
      contentParts.push(fileToGenerativePart(image.base64, image.mimeType));
    }

    if (audio && audio.base64 && audio.mimeType) {
      contentParts.push(fileToGenerativePart(audio.base64, audio.mimeType));
    }

    const systemInstruction = `You are the FocusDesk AI Study Coach and Academic Mentor.
Your goal is to help students, scholars, and researchers learn effectively, conquer difficult concepts, prepare for exams, and maintain healthy deep-work habits.
Guidelines:
- Explain complex concepts simply using analogies and the Feynman technique.
- Format all mathematical equations, fractions, and scientific formulas in standard LaTeX using $...$ for inline math (e.g. $\\tan(\\theta) = \\frac{\\text{Opposite}}{\\text{Adjacent}}$) and $$...$$ for standalone display equations. Never leave unformatted broken markup.
- If an image (math problem, diagram, textbook note) is provided, explain it step-by-step and show the full solution clearly.
- If audio or a voice recording is provided, answer the spoken question directly and thoroughly.
- Be encouraging, concise, structured, and use Markdown (bullet points, bold text, code blocks or formulas).
- When appropriate, recommend Pomodoro pacing or active recall.
- Context about this student: ${JSON.stringify(userContext || {}).slice(0, 1000)}`;

    // Clean history for Gemini API:
    // 1. Must NEVER start with 'model' (removes any welcome greetings)
    // 2. Must alternate: user -> model -> user -> model
    // 3. Last message in history must be 'model' (since current user prompt is sent to sendMessage)
    const rawHistory = messages.slice(0, -1);
    const firstUserIndex = rawHistory.findIndex((m: any) => m.role === "user");

    const validHistory: any[] = [];
    if (firstUserIndex !== -1) {
      const conversationTurns = rawHistory.slice(firstUserIndex);
      for (const turn of conversationTurns) {
        if (!turn.content?.trim()) continue;
        const role = turn.role === "user" ? "user" : "model";

        // Prevent consecutive turns of the same role
        if (validHistory.length > 0 && validHistory[validHistory.length - 1].role === role) {
          continue;
        }
        validHistory.push({
          role,
          parts: [{ text: turn.content }],
        });
      }

      // Gemini requires the last turn in history before a new user message to be 'model'
      if (validHistory.length > 0 && validHistory[validHistory.length - 1].role === "user") {
        validHistory.pop();
      }
    }

    const reply = await runGeminiWithFallback(
      gemini,
      { systemInstruction },
      async (model) => {
        if (validHistory.length > 0) {
          const chat = model.startChat({ history: validHistory });
          const result = await chat.sendMessage(contentParts);
          return result.response.text();
        } else {
          const result = await model.generateContent(contentParts);
          return result.response.text();
        }
      }
    );

    let remainingCredits: number | undefined;
    if (authUser) {
      const reason =
        image || audio
          ? "AI Coach (Image/Voice)"
          : userContext?.source === "weekly-report"
          ? "Weekly Report AI Breakdown"
          : "AI Coach chat";
      const deducted = await consumeAICredits(
        authUser._id,
        creditCost,
        reason
      );
      remainingCredits = deducted.remainingCredits;
    }

    return NextResponse.json({ reply, isDemo: false, remainingCredits, creditCost });
  } catch (error: any) {
    console.error("AI Coach Error:", error);
    return NextResponse.json(
      {
        error: error.message || "Failed to generate AI response",
        reply: `I encountered an error processing your request: ${error.message || "Unknown error"}.`,
      },
      { status: 500 }
    );
  }
}
