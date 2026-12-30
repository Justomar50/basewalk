import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RepoFile } from "../github/fetcher";
import {
  buildPackedRepoContext,
  formatWithLineNumbers,
  isConfigOrManifestPath,
  isTinyBarrelFile,
  scoreFile,
  scorePath,
} from "../github/ranker";

describe("ranker", () => {
  it("prioritizes root configs and entrypoints over tests", () => {
    assert.ok(scorePath("package.json") > scorePath("src/index.ts"));
    assert.ok(scorePath("src/index.ts") > scorePath("tests/unit/foo.test.ts"));
  });

  it("deprioritizes tiny re-export barrel files below real business logic", () => {
    const barrel: RepoFile = {
      path: "src/index.ts",
      content: [
        "// Public exports",
        'export * from "./auth";',
        'export * from "./billing";',
        'export { createApp } from "./app";',
      ].join("\n"),
      sizeBytes: 120,
    };

    const businessLogic: RepoFile = {
      path: "src/billing.ts",
      content: [
        "export function calculateInvoiceTotal(items: Array<{ price: number; qty: number }>): number {",
        "  let subtotal = 0;",
        "  for (const item of items) {",
        "    subtotal += item.price * item.qty;",
        "  }",
        "  return Math.round(subtotal * 100) / 100;",
        "}",
      ].join("\n"),
      sizeBytes: 260,
    };

    assert.equal(isTinyBarrelFile(barrel), true);
    assert.equal(isTinyBarrelFile(businessLogic), false);
    assert.ok(scoreFile(businessLogic) > scoreFile(barrel));
  });

  it("does not penalize a small real entrypoint containing export function main()", () => {
    const entrypoint: RepoFile = {
      path: "src/index.ts",
      content: [
        'import { startServer } from "./server";',
        "",
        "export function main() {",
        "  return startServer({ port: 3000 });",
        "}",
      ].join("\n"),
      sizeBytes: 115,
    };

    assert.equal(isTinyBarrelFile(entrypoint), false);
    assert.ok(scoreFile(entrypoint) > 0);
  });

  it("caps config and manifest files to at most 6 slots in buildPackedRepoContext", () => {
    const files = new Map<string, RepoFile>();
    const configPaths = [
      "package.json",
      "tsconfig.json",
      "next.config.ts",
      "vite.config.ts",
      "Dockerfile",
      "docker-compose.yml",
      ".env.example",
      "apps/web/package.json",
      "apps/api/package.json",
      "packages/core/package.json",
    ];
    for (const p of configPaths) {
      assert.equal(isConfigOrManifestPath(p), true);
      files.set(p, {
        path: p,
        content: '{"name":"cfg"}',
        sizeBytes: 300,
      });
    }

    const srcPaths = [
      "src/router.ts",
      "src/auth.ts",
      "src/payments.ts",
      "src/database.ts",
    ];
    for (const p of srcPaths) {
      assert.equal(isConfigOrManifestPath(p), false);
      files.set(p, {
        path: p,
        content: `export function handle_${p.replace(/\W/g, "_")}() { return true; }`,
        sizeBytes: 400,
      });
    }

    const allPaths = [...configPaths, ...srcPaths];
    const packed = buildPackedRepoContext(allPaths, files);

    const packedConfigs = packed.selectedPaths.filter((p) =>
      isConfigOrManifestPath(p)
    );
    assert.ok(packedConfigs.length <= 6);
    for (const src of srcPaths) {
      assert.ok(packed.selectedPaths.includes(src));
    }
  });

  it("tracks sentLines and totalLines accurately", () => {
    const content = Array.from({ length: 10 }, (_, i) => `line ${i + 1}`).join(
      "\n"
    );
    const formatted = formatWithLineNumbers(content, 4);
    assert.equal(formatted.sentLines, 4);
    assert.equal(formatted.totalLines, 10);
    assert.ok(formatted.text.includes("1: line 1"));
    assert.ok(formatted.text.includes("4: line 4"));
    assert.ok(formatted.text.includes("6 more lines truncated"));
  });

  it("falls back to truncating top file if maxChars is very small", () => {
    const bigContent = "a".repeat(10_000);
    const files = new Map<string, RepoFile>([
      ["package.json", { path: "package.json", content: bigContent, sizeBytes: 10_000 }],
    ]);
    const packed = buildPackedRepoContext(["package.json"], files, 500);
    assert.deepEqual(packed.selectedPaths, ["package.json"]);
    assert.ok(packed.packedFiles.includes("=== FILE: package.json ==="));
    assert.ok((packed.sentLineCounts.get("package.json") ?? 0) >= 1);
  });

  it("ranks core Go source files above *_test.go, changelogs, and CI workflows", () => {
    const ginGo: RepoFile = { path: "gin.go", content: "package gin\n", sizeBytes: 26_000 };
    const contextGo: RepoFile = { path: "context.go", content: "package gin\n", sizeBytes: 45_000 };
    const bindingGo: RepoFile = { path: "binding/binding.go", content: "package binding\n", sizeBytes: 4_000 };
    const ginTest: RepoFile = { path: "gin_test.go", content: "package gin\n", sizeBytes: 8_000 };
    const changelog: RepoFile = { path: "CHANGELOG.md", content: "# Changelog\n", sizeBytes: 6_000 };
    const workflow: RepoFile = { path: ".github/workflows/gin.yml", content: "name: ci\n", sizeBytes: 1_500 };

    assert.ok(scoreFile(ginGo) > scoreFile(ginTest));
    assert.ok(scoreFile(contextGo) > scoreFile(ginTest));
    assert.ok(scoreFile(contextGo) > scoreFile(changelog));
    assert.ok(scoreFile(bindingGo) > scoreFile(changelog));
    assert.ok(scoreFile(bindingGo) > scoreFile(workflow));
  });

  it("ranks core Python and Go/Rust standard directories above tests", () => {
    assert.ok(
      scorePath("fastapi/applications.py") > scorePath("tests/test_app.py")
    );
    assert.ok(scorePath("fastapi/applications.py") > scorePath("conftest.py"));
    assert.ok(scorePath("cmd/server/router.go") > scorePath("misc/server/router.go"));
    assert.ok(scorePath("internal/engine/run.go") > scorePath("misc/engine/run.go"));
    assert.ok(scorePath("crates/grep/search.rs") > scorePath("misc/grep/search.rs"));
  });
});
