import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RepoFile } from "../github/fetcher";
import { retrieveRelevantFiles } from "../github/retriever";

describe("retrieveRelevantFiles", () => {
  const files = new Map<string, RepoFile>([
    [
      "package.json",
      {
        path: "package.json",
        content: '{"name":"sample-app","scripts":{"dev":"next dev"}}',
        sizeBytes: 52,
      },
    ],
    [
      "src/auth/jwtVerifier.ts",
      {
        path: "src/auth/jwtVerifier.ts",
        content: [
          "export function verifyJwtToken(token: string): boolean {",
          "  return token.startsWith('eyJ');",
          "}",
        ].join("\n"),
        sizeBytes: 95,
      },
    ],
    [
      "src/billing/invoiceCalculator.ts",
      {
        path: "src/billing/invoiceCalculator.ts",
        content: [
          "export function computeInvoiceTotal(subtotal: number, taxRate: number): number {",
          "  return subtotal * (1 + taxRate);",
          "}",
        ].join("\n"),
        sizeBytes: 120,
      },
    ],
    [
      "src/ui/footer.tsx",
      {
        path: "src/ui/footer.tsx",
        content: "export function Footer() { return <footer>Basewalk</footer>; }",
        sizeBytes: 64,
      },
    ],
  ]);

  const allPaths = Array.from(files.keys()).sort();

  it("ranks files matching question path and content tokens highest", () => {
    const result = retrieveRelevantFiles(
      "How does verifyJwtToken handle auth?",
      allPaths,
      files
    );

    assert.equal(result.selectedPaths[0], "src/auth/jwtVerifier.ts");
    assert.ok(result.packedFiles.includes("=== FILE: src/auth/jwtVerifier.ts ==="));
    assert.ok(result.packedFiles.includes("1: export function verifyJwtToken"));
    assert.equal(result.sentLineCounts.get("src/auth/jwtVerifier.ts"), 3);
  });

  it("falls back to architectural baseline for non-Latin questions", () => {
    const result = retrieveRelevantFiles(
      "كيف يعمل هذا المشروع بشكل عام؟",
      allPaths,
      files
    );

    assert.ok(result.selectedPaths.length > 0);
    assert.equal(result.selectedPaths[0], "package.json");
  });

  it("respects maxChars and tracks sentLineCounts accurately for long files", () => {
    const longContent = Array.from(
      { length: 300 },
      (_, i) => `export const billingItem${i + 1} = ${i + 1};`
    ).join("\n");

    const largeFiles = new Map<string, RepoFile>([
      [
        "src/billing/ledger.ts",
        {
          path: "src/billing/ledger.ts",
          content: longContent,
          sizeBytes: longContent.length,
        },
      ],
      [
        "src/other.ts",
        {
          path: "src/other.ts",
          content: "export const other = 1;\n".repeat(150),
          sizeBytes: 3600,
        },
      ],
    ]);

    // Default cap per file is 240 lines
    const normal = retrieveRelevantFiles(
      "billing ledger",
      ["src/billing/ledger.ts", "src/other.ts"],
      largeFiles,
      48_000,
      14
    );
    assert.equal(normal.selectedPaths[0], "src/billing/ledger.ts");
    assert.equal(normal.sentLineCounts.get("src/billing/ledger.ts"), 240);

    // Small maxChars triggers safe truncation fallback
    const tight = retrieveRelevantFiles(
      "billing ledger",
      ["src/billing/ledger.ts", "src/other.ts"],
      largeFiles,
      800,
      14
    );
    assert.deepEqual(tight.selectedPaths, ["src/billing/ledger.ts"]);
    const sentLines = tight.sentLineCounts.get("src/billing/ledger.ts") ?? 0;
    assert.ok(sentLines >= 1 && sentLines < 240);
  });

  it("slices a centered window with exact 1-indexed line numbers when a match occurs past line 180", () => {
    const lines = Array.from({ length: 350 }, (_, i) =>
      i + 1 === 250
        ? "export function reconcileWebhookSignature(payload: string) { return payload; }"
        : `export const fillerLine${i + 1} = ${i + 1};`
    );
    const deepFileContent = lines.join("\n");

    const deepFiles = new Map<string, RepoFile>([
      [
        "src/webhooks/handler.ts",
        {
          path: "src/webhooks/handler.ts",
          content: deepFileContent,
          sizeBytes: deepFileContent.length,
        },
      ],
    ]);

    const result = retrieveRelevantFiles(
      "How does reconcileWebhookSignature work?",
      ["src/webhooks/handler.ts"],
      deepFiles
    );

    const ranges = result.sentRanges.get("src/webhooks/handler.ts");
    assert.deepEqual(ranges, [{ start: 220, end: 340 }]);
    assert.ok(result.packedFiles.includes("250: export function reconcileWebhookSignature"));
    assert.ok(result.packedFiles.includes("220: export const fillerLine220"));
  });
});
