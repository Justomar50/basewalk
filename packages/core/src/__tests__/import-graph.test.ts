import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RepoFile } from "../github/fetcher";
import { extractModuleImportGraph } from "../parsers/import-graph";

function makeFile(path: string, content: string): [string, RepoFile] {
  return [path, { path, content, sizeBytes: Buffer.byteLength(content, "utf8") }];
}

describe("extractModuleImportGraph", () => {
  it("resolves workspace packages and relative imports across modules", () => {
    const files = new Map<string, RepoFile>([
      makeFile(
        "packages/core/package.json",
        JSON.stringify({ name: "@basewalk/core" })
      ),
      makeFile(
        "apps/web/src/page.tsx",
        [
          'import { analyze } from "@basewalk/core";',
          'import { format } from "@basewalk/core/utils";',
          'import { Button } from "./components/button";',
        ].join("\n")
      ),
      makeFile(
        "apps/web/src/api.ts",
        'export { run } from "@basewalk/core";\n'
      ),
      makeFile(
        "src/ai/analyzer.ts",
        [
          'import { fetchRepo } from "../github/fetcher";',
          'import { scoreFile } from "../github/ranker";',
        ].join("\n")
      ),
      makeFile("src/github/fetcher.ts", "export const fetchRepo = () => {};\n"),
      makeFile("src/github/ranker.ts", "export const scoreFile = () => {};\n"),
    ]);

    const { edges, summary } = extractModuleImportGraph(files);

    const webToCore = edges.find(
      (e) => e.from === "apps/web" && e.to === "packages/core"
    );
    assert.ok(webToCore);
    assert.equal(webToCore.count, 3);

    const aiToGithub = edges.find(
      (e) => e.from === "src/ai" && e.to === "src/github"
    );
    assert.ok(aiToGithub);
    assert.equal(aiToGithub.count, 2);

    assert.ok(summary.includes("apps/web -> packages/core (3 imports)"));
    assert.ok(summary.includes("src/ai -> src/github (2 imports)"));
  });

  it("extracts Python and Rust inter-module imports", () => {
    const files = new Map<string, RepoFile>([
      makeFile("api/routes.py", "from services.auth import verify\n"),
      makeFile("services/auth.py", "def verify(): pass\n"),
      makeFile("src/api/handler.rs", "use crate::storage::db;\n"),
      makeFile("src/storage/db.rs", "pub fn connect() {}\n"),
    ]);

    const { edges } = extractModuleImportGraph(files);

    assert.ok(edges.some((e) => e.from === "api" && e.to === "services" && e.count === 1));
    assert.ok(
      edges.some(
        (e) => e.from === "src/api" && e.to === "src/storage" && e.count === 1
      )
    );
  });
});
