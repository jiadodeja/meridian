import { NextRequest, NextResponse } from "next/server";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { REWRITE_PROMPT } from "@/lib/prompts/rewrite";
import { withHandler } from "@/lib/api";
import { logger } from "@/lib/logger";

// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/ai/rewrite
// Body: { content: string, type: "resume" | "cover_letter", instructions?: string }
// ---------------------------------------------------------------------------
export const POST = withHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;

    // 1. Auth check
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Ownership check — user must own the job the draft belongs to
    const job = await prisma.job.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    // 3. Parse and validate body
    let body: { content?: unknown; type?: unknown; instructions?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const { content, type, instructions } = body;

    if (typeof content !== "string" || content.trim().length === 0) {
      return NextResponse.json({ error: "content is required." }, { status: 400 });
    }
    if (content.length > 100_000) {
      return NextResponse.json(
        { error: "content exceeds maximum allowed length." },
        { status: 400 }
      );
    }
    if (type !== "resume" && type !== "cover_letter") {
      return NextResponse.json(
        { error: "type must be 'resume' or 'cover_letter'." },
        { status: 400 }
      );
    }

    const documentType = type === "resume" ? "resume" : "cover letter";
    const instructionText =
      typeof instructions === "string" && instructions.trim().length > 0
        ? instructions.trim()
        : "Apply general quality improvements only.";

    // 4. Fill prompt placeholders
    const filledPrompt = REWRITE_PROMPT.replace(/\{\{document_type\}\}/g, documentType)
      .replace(/\{\{instructions\}\}/g, instructionText)
      .replace(/\{\{current_draft\}\}/g, content);

    // 5. Call Google Generative AI
    try {
      const { text } = await generateText({
        model: google(process.env.GEMINI_MODEL ?? "gemini-1.5-flash"),
        prompt: filledPrompt,
        maxTokens: 4000,
      });
      return NextResponse.json({ improved: text });
    } catch (err) {
      logger.error("AI rewrite failed", { err, jobId: id, userId: user.id });
      return NextResponse.json({ error: "Rewrite failed. Please try again." }, { status: 500 });
    }
  }
);
