import { NextRequest, NextResponse } from "next/server";
import {
  getGeminiClient,
  fileToGenerativePart,
  runGeminiWithFallback,
  GradedAnswerEvaluation,
} from "@/lib/ai-service";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { AI_COSTS, checkUserCredits, consumeAICredits } from "@/lib/credits";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const ALLOWED_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

interface AttachmentFile {
  base64: string;
  mimeType: string;
  name?: string;
}

function sanitizeAttachmentList(input: unknown, maxItems: number): AttachmentFile[] {
  if (!Array.isArray(input)) return [];
  const valid: AttachmentFile[] = [];
  for (const item of input.slice(0, maxItems)) {
    if (!item || typeof item !== "object") continue;
    const rawBase64 = typeof (item as any).base64 === "string" ? (item as any).base64 : "";
    const rawMime = typeof (item as any).mimeType === "string" ? (item as any).mimeType.split(";")[0].trim().toLowerCase() : "";
    const name = typeof (item as any).name === "string" ? (item as any).name.slice(0, 120) : "document";
    if (!rawBase64 || !ALLOWED_MIMES.has(rawMime)) continue;
    valid.push({ base64: rawBase64, mimeType: rawMime, name });
  }
  return valid;
}

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "ai:grade",
      limit: 10,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const body = await req.json().catch(() => ({}));
    const subject =
      typeof body.subject === "string" && body.subject.trim()
        ? body.subject.trim().slice(0, 80)
        : "General Subject";
    const examTitle =
      typeof body.examTitle === "string" && body.examTitle.trim()
        ? body.examTitle.trim().slice(0, 120)
        : `${subject} Answer Sheet Evaluation`;
    const strictness =
      body.strictness === "lenient" || body.strictness === "strict"
        ? body.strictness
        : "standard";
    const rubricNotes =
      typeof body.rubricNotes === "string" ? body.rubricNotes.trim().slice(0, 1500) : "";
    const questionPaperText =
      typeof body.questionPaperText === "string"
        ? body.questionPaperText.trim().slice(0, 12000)
        : "";
    const totalMarksOverride =
      typeof body.totalMarksOverride === "number" && body.totalMarksOverride > 0
        ? Math.min(1000, body.totalMarksOverride)
        : null;

    const questionPaperFiles = sanitizeAttachmentList(body.questionPaperFiles, 6);
    const answerSheetFiles = sanitizeAttachmentList(body.answerSheetFiles, 8);

    if (answerSheetFiles.length === 0) {
      return NextResponse.json(
        { error: "Please upload at least one PDF or photo of the student's handwritten answer sheet." },
        { status: 400 }
      );
    }

    if (questionPaperFiles.length === 0 && !questionPaperText) {
      return NextResponse.json(
        { error: "Please upload the Question Paper (PDF/image) or paste the questions." },
        { status: 400 }
      );
    }

    const gemini = getGeminiClient();
    const session = await auth();
    const authUser = session?.user ? await getAuthenticatedUser(session) : null;

    if (gemini && !authUser) {
      return NextResponse.json(
        {
          error: "Please sign in to grade handwritten answer sheets with AI.",
          code: "AUTH_REQUIRED",
        },
        { status: 401 }
      );
    }

    if (gemini && authUser) {
      const creditCheck = await checkUserCredits(authUser._id, AI_COSTS.ANSWER_GRADER);
      if (!creditCheck.hasEnough) {
        return NextResponse.json(
          {
            error: `Checking a handwritten answer sheet requires ${AI_COSTS.ANSWER_GRADER} AI Credits (balance: ${creditCheck.currentCredits}). Earn more from Achievements or Referrals!`,
            code: "INSUFFICIENT_CREDITS",
            remainingCredits: creditCheck.currentCredits,
          },
          { status: 402 }
        );
      }
    }

    let evaluation: GradedAnswerEvaluation;

    if (!gemini) {
      evaluation = {
        examTitle,
        subject,
        totalAwarded: 14,
        totalMax: totalMarksOverride || 20,
        percentage: 70,
        letterGrade: "B",
        overallFeedback:
          "Demo Evaluation (configure GEMINI_API_KEY in .env.local for live handwriting OCR & marking). Good conceptual grasp on core definitions; step-by-step derivation needs clearer intermediate units.",
        questions: [
          {
            questionNumber: "Q1",
            questionText: "Sample Question 1 from Question Paper",
            topic: "Core Concepts",
            awardedMarks: 8,
            maxMarks: 10,
            status: "partial",
            transcribedAnswer: "Student wrote key formula and reached numerical result with minor sign slip.",
            mistakesFound: ["Skipped showing intermediate substitution step"],
            expectedKeyPoints: ["State governing formula", "Substitute values with SI units", "Verify sign"],
            improvementTip: "Write each substitution step cleanly before simplifying.",
          },
          {
            questionNumber: "Q2",
            questionText: "Sample Question 2 from Question Paper",
            topic: "Applied Problem Solving",
            awardedMarks: 6,
            maxMarks: 10,
            status: "partial",
            transcribedAnswer: "Started correct approach; diagram lacked axis labels.",
            mistakesFound: ["Missing axis labels and final conclusion statement"],
            expectedKeyPoints: ["Label axes clearly", "Conclude with boundary condition"],
            improvementTip: "Always box final answers with units and label diagram axes.",
          },
        ],
        strongTopics: [
          {
            topic: "Core Definitions & Formula Recall",
            masteryPct: 85,
            reason: "Correctly recalled primary equations without confusion.",
          },
        ],
        weakTopics: [
          {
            topic: "Stepwise Derivations & Units",
            masteryPct: 55,
            gapSummary: "Intermediate steps and unit conversions were skipped under time pressure.",
            actionPlan: "Practice writing 5 timed past-paper solutions showing every intermediate step.",
          },
        ],
        improvementPlan: [
          "Review marked mistakes in weak topics for 30 minutes using Focus Timer.",
          "Create flashcards for commonly dropped units and boundary conditions.",
        ],
      };
      return NextResponse.json({ evaluation, isDemo: true });
    }

    const strictnessDesc =
      strictness === "lenient"
        ? "Lenient: award generous partial credit whenever conceptual understanding is evident."
        : strictness === "strict"
        ? "Strict Board/University Examiner: deduct marks for missing units, skipped intermediate steps, imprecise terminology, or incomplete justifications."
        : "Standard Academic Examiner: award fair step-by-step partial credit based on marking scheme accuracy.";

    const instructionText = `You are an expert human academic examiner, handwriting OCR reader, and subject tutor grading a student's handwritten answer sheet against an official question paper.

Exam Title: "${examTitle}"
Subject: "${subject}"
Marking Strictness: ${strictnessDesc}
${totalMarksOverride ? `Expected Total Marks: ${totalMarksOverride}` : "Infer max marks per question directly from the Question Paper (or assign fair marks summing cleanly if unstated)."}
${rubricNotes ? `Examiner / Rubric Instructions: ${rubricNotes}` : ""}
${questionPaperText ? `\nQuestion Paper Text Provided:\n"""\n${questionPaperText}\n"""\n` : ""}

Instructions:
1. Carefully read every attached Question Paper file (PDF or images) and/or question text.
2. Carefully read every attached Student Handwritten Answer Sheet file (PDF or photos). Accurately transcribe the student's handwritten answers (including math, equations, formulas, diagrams).
3. Grade each question fairly, award step-by-step marks, list exact mistakes made, list expected marking-scheme key points, and give a concise actionable improvement tip.
4. Classify the student's performance into **strongTopics** (topics where the student scored >= 75% or demonstrated strong mastery) and **weakTopics** (topics below 75% or containing conceptual/procedural gaps needing improvement), with concrete action plans.
5. Produce a prioritized **improvementPlan** checklist so the student knows exactly what to study next.

Return STRICT JSON matching this schema (no markdown fences):
{
  "examTitle": "string",
  "subject": "string",
  "totalAwarded": number,
  "totalMax": number,
  "percentage": number,
  "letterGrade": "string (e.g. A+, A, B+, B, C, D, F)",
  "overallFeedback": "string (3-4 sentence constructive examiner summary)",
  "questions": [
    {
      "questionNumber": "Q1",
      "questionText": "Brief question summary",
      "topic": "Specific syllabus topic",
      "awardedMarks": number,
      "maxMarks": number,
      "status": "full" | "partial" | "incorrect" | "unattempted",
      "transcribedAnswer": "Concise accurate transcription of what the student wrote",
      "mistakesFound": ["specific error 1"],
      "expectedKeyPoints": ["key marking point 1"],
      "improvementTip": "specific advice to get full marks"
    }
  ],
  "strongTopics": [
    { "topic": "Topic name", "masteryPct": 85, "reason": "Why this is strong" }
  ],
  "weakTopics": [
    { "topic": "Topic name", "masteryPct": 45, "gapSummary": "Exact misconception or error pattern", "actionPlan": "Targeted drill or revision step" }
  ],
  "improvementPlan": ["Action step 1", "Action step 2", "Action step 3"]
}`;

    const parts: any[] = [instructionText];
    if (questionPaperFiles.length > 0) {
      parts.push("=== QUESTION PAPER DOCUMENTS BELOW ===");
      for (const f of questionPaperFiles) {
        parts.push(fileToGenerativePart(f.base64, f.mimeType));
      }
    }
    parts.push("=== STUDENT HANDWRITTEN ANSWER SHEET DOCUMENTS BELOW ===");
    for (const f of answerSheetFiles) {
      parts.push(fileToGenerativePart(f.base64, f.mimeType));
    }

    const rawText = await runGeminiWithFallback(
      gemini,
      { generationConfig: { responseMimeType: "application/json" } },
      async (model) => {
        const result = await model.generateContent(parts);
        return result.response.text();
      }
    );

    const cleaned = rawText.replace(/```json\n?/g, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(cleaned) as GradedAnswerEvaluation;

    // Normalize numeric totals defensively
    const questions = Array.isArray(parsed.questions) ? parsed.questions : [];
    const sumAwarded = questions.reduce((s, q) => s + (Number(q.awardedMarks) || 0), 0);
    const sumMax = questions.reduce((s, q) => s + (Number(q.maxMarks) || 0), 0);
    const totalMax = Number(parsed.totalMax) || sumMax || totalMarksOverride || 100;
    const totalAwarded =
      typeof parsed.totalAwarded === "number" ? parsed.totalAwarded : sumAwarded;
    const percentage =
      totalMax > 0 ? Math.min(100, Math.max(0, Math.round((totalAwarded / totalMax) * 100))) : 0;

    evaluation = {
      examTitle: parsed.examTitle || examTitle,
      subject: parsed.subject || subject,
      totalAwarded: Number(totalAwarded.toFixed(1)),
      totalMax: Number(totalMax.toFixed(1)),
      percentage,
      letterGrade: parsed.letterGrade || (percentage >= 90 ? "A+" : percentage >= 80 ? "A" : percentage >= 70 ? "B" : percentage >= 55 ? "C" : "D"),
      overallFeedback: parsed.overallFeedback || "",
      questions,
      strongTopics: Array.isArray(parsed.strongTopics) ? parsed.strongTopics : [],
      weakTopics: Array.isArray(parsed.weakTopics) ? parsed.weakTopics : [],
      improvementPlan: Array.isArray(parsed.improvementPlan) ? parsed.improvementPlan : [],
    };

    let remainingCredits: number | undefined;
    if (authUser) {
      const deducted = await consumeAICredits(
        authUser._id,
        AI_COSTS.ANSWER_GRADER,
        `Answer Sheet Evaluation: ${evaluation.examTitle}`
      );
      remainingCredits = deducted.remainingCredits;
    }

    return NextResponse.json({
      evaluation,
      isDemo: false,
      remainingCredits,
      creditCost: AI_COSTS.ANSWER_GRADER,
    });
  } catch (error: any) {
    console.error("AI Answer Grader Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to evaluate handwritten answer sheet" },
      { status: 500 }
    );
  }
}
