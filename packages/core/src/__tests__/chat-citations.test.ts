import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractAndVerifyChatCitations } from "../ai/chat";
import type { RepoFile } from "../github/fetcher";
import type { LineRange } from "../github/retriever";

describe("extractAndVerifyChatCitations", () => {
  const files = new Map<string, RepoFile>([
    [
      "src/server.ts",
      {
        path: "src/server.ts",
        content: [
          "import http from 'node:http';",
          "const PORT = 3000;",
          "export function start() {",
          "  return http.createServer().listen(PORT);",
          "}",
          "export const ready = true;",
        ].join("\n"),
        sizeBytes: 140,
      },
    ],
    [
      "src/config.ts",
      {
        path: "src/config.ts",
        content: Array.from(
          { length: 20 },
          (_, i) => `export const cfg${i + 1} = ${i + 1};`
        ).join("\n"),
        sizeBytes: 420,
      },
    ],
    [
      "empty.ts",
      {
        path: "empty.ts",
        content: "",
        sizeBytes: 0,
      },
    ],
  ]);

  it("extracts valid line ranges and single-line #L5 citations with exact snippets", () => {
    const markdown = [
      "The server boots in `src/server.ts#L3-L5` and exposes a flag at `src/server.ts#L6`.",
      "Also works without second L: `src/server.ts#L1-2`.",
    ].join(" ");

    const citations = extractAndVerifyChatCitations(markdown, files);

    assert.equal(citations.length, 3);

    assert.equal(citations[0]?.filePath, "src/server.ts");
    assert.equal(citations[0]?.startLine, 3);
    assert.equal(citations[0]?.endLine, 5);
    assert.equal(citations[0]?.verified, true);
    assert.equal(
      citations[0]?.snippet,
      "export function start() {\n  return http.createServer().listen(PORT);\n}"
    );

    assert.equal(citations[1]?.startLine, 6);
    assert.equal(citations[1]?.endLine, 6);
    assert.equal(citations[1]?.snippet, "export const ready = true;");

    assert.equal(citations[2]?.startLine, 1);
    assert.equal(citations[2]?.endLine, 2);
    assert.equal(
      citations[2]?.snippet,
      "import http from 'node:http';\nconst PORT = 3000;"
    );
  });

  it("deduplicates repeated citations and caps output at 8 citations", () => {
    const repeated = [
      "See `src/server.ts#L1-L2` and again `./src/server.ts#L1-L2`.",
      "And many config lines:",
      "`src/config.ts#L1` `src/config.ts#L2` `src/config.ts#L3` `src/config.ts#L4`",
      "`src/config.ts#L5` `src/config.ts#L6` `src/config.ts#L7` `src/config.ts#L8` `src/config.ts#L9`",
    ].join(" ");

    const citations = extractAndVerifyChatCitations(repeated, files);

    assert.equal(citations.length, 8);
    assert.equal(citations[0]?.filePath, "src/server.ts");
    assert.equal(citations[1]?.filePath, "src/config.ts");
    assert.equal(citations[1]?.startLine, 1);
  });

  it("rejects missing files, reversed ranges, out-of-bounds ranges, and any overshoot beyond sentMax", () => {
    const sentLineCounts = new Map<string, number>([
      ["src/config.ts", 5],
      ["src/server.ts", 6],
    ]);

    const markdown = [
      "Missing: `src/nonexistent.ts#L1-L3`",
      "Reversed: `src/server.ts#L5-L2`",
      "Way out of bounds: `src/server.ts#L1-L50`",
      "Overshoot by 1 beyond sentMax: `src/config.ts#L1-L6`",
      "Exact sentMax: `src/config.ts#L1-L5`",
      "Unread empty file: `empty.ts#L1`",
    ].join("\n");

    const citations = extractAndVerifyChatCitations(
      markdown,
      files,
      sentLineCounts
    );

    assert.equal(citations.length, 1);
    assert.equal(citations[0]?.filePath, "src/config.ts");
    assert.equal(citations[0]?.startLine, 1);
    assert.equal(citations[0]?.endLine, 5);
    assert.equal(citations[0]?.snippet?.split("\n").length, 5);
  });

  it("supports Next.js dynamic routes, SvelteKit +page.svelte, Remix $id.tsx, and extensionless filenames", () => {
    const specialFiles = new Map<string, RepoFile>([
      [
        "apps/web/src/app/[owner]/[repo]/page.tsx",
        {
          path: "apps/web/src/app/[owner]/[repo]/page.tsx",
          content: "export default function Page() {\n  return null;\n}",
          sizeBytes: 48,
        },
      ],
      [
        "src/routes/+page.svelte",
        {
          path: "src/routes/+page.svelte",
          content: "<script>\n  export let data;\n</script>\n<h1>{data.title}</h1>",
          sizeBytes: 60,
        },
      ],
      [
        "app/routes/posts.$id.tsx",
        {
          path: "app/routes/posts.$id.tsx",
          content: "export async function loader() {\n  return { ok: true };\n}",
          sizeBytes: 56,
        },
      ],
      [
        "Dockerfile",
        {
          path: "Dockerfile",
          content: "FROM node:22-alpine\nWORKDIR /app\nCMD [\"node\", \"index.js\"]",
          sizeBytes: 56,
        },
      ],
    ]);

    const markdown = [
      "Route is defined in `apps/web/src/app/[owner]/[repo]/page.tsx#L1-L2`,",
      "SvelteKit in `src/routes/+page.svelte#L1-L3`,",
      "Remix in `app/routes/posts.$id.tsx#L1-L2`,",
      "and built via `Dockerfile#L1-L2`.",
    ].join(" ");
    const citations = extractAndVerifyChatCitations(markdown, specialFiles);

    assert.equal(citations.length, 4);
    assert.equal(
      citations[0]?.filePath,
      "apps/web/src/app/[owner]/[repo]/page.tsx"
    );
    assert.equal(citations[1]?.filePath, "src/routes/+page.svelte");
    assert.equal(citations[2]?.filePath, "app/routes/posts.$id.tsx");
    assert.equal(citations[3]?.filePath, "Dockerfile");
    assert.equal(citations[3]?.snippet, "FROM node:22-alpine\nWORKDIR /app");
  });

  it("verifies citations past line 240 via inspectedRanges and marks >45-line citations as truncated", () => {
    const longContent = Array.from(
      { length: 400 },
      (_, i) => `export const line${i + 1} = ${i + 1};`
    ).join("\n");
    const longFiles = new Map<string, RepoFile>([
      [
        "src/big.ts",
        {
          path: "src/big.ts",
          content: longContent,
          sizeBytes: longContent.length,
        },
      ],
    ]);

    const inspectedRanges = new Map<string, LineRange[]>([
      [
        "src/big.ts",
        [
          { start: 1, end: 240 },
          { start: 280, end: 360 },
        ],
      ],
    ]);

    const markdown = [
      "Deep inspected range: `src/big.ts#L300-L310`.",
      "Uninspected gap (rejected): `src/big.ts#L250-L260`.",
      "Long range truncated to 45 lines: `src/big.ts#L285-L350`.",
    ].join(" ");

    const citations = extractAndVerifyChatCitations(
      markdown,
      longFiles,
      undefined,
      inspectedRanges
    );

    assert.equal(citations.length, 2);

    assert.equal(citations[0]?.startLine, 300);
    assert.equal(citations[0]?.endLine, 310);
    assert.equal(citations[0]?.truncated, undefined);
    assert.equal(citations[0]?.requestedEndLine, undefined);

    assert.equal(citations[1]?.startLine, 285);
    assert.equal(citations[1]?.endLine, 329);
    assert.equal(citations[1]?.requestedEndLine, 350);
    assert.equal(citations[1]?.truncated, true);
    assert.equal(citations[1]?.snippet?.split("\n").length, 45);
  });
});
