import type { RepoFile } from "./fetcher";

const HIGH_PRIORITY_FILES = new Set([
  "readme.md",
  "readme",
  "package.json",
  ".env.example",
  ".env.sample",
  ".env.template",
  ".env.dist",
  "dockerfile",
  "docker-compose.yml",
  "docker-compose.yaml",
  "pyproject.toml",
  "requirements.txt",
  "cargo.toml",
  "go.mod",
  "makefile",
  "tsconfig.json",
  "next.config.ts",
  "next.config.mjs",
  "next.config.js",
  "vite.config.ts",
  "vite.config.js",
  "prisma/schema.prisma",
]);

const ENTRYPOINT_NAMES = new Set([
  "index.ts",
  "index.tsx",
  "index.js",
  "index.jsx",
  "main.ts",
  "main.tsx",
  "main.js",
  "main.py",
  "main.go",
  "main.rs",
  "app.ts",
  "app.tsx",
  "app.js",
  "app.py",
  "server.ts",
  "server.js",
  "page.tsx",
  "layout.tsx",
  "route.ts",
  "cli.ts",
  "cli.js",
  "lib.rs",
]);

const SOURCE_CODE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".go",
  ".rs",
  ".py",
  ".java",
  ".kt",
  ".cs",
  ".rb",
  ".php",
  ".swift",
  ".c",
  ".cc",
  ".cpp",
  ".h",
  ".hpp",
  ".ex",
  ".exs",
  ".scala",
  ".zig",
  ".vue",
  ".svelte",
]);

const BOILERPLATE_META_FILES = new Set([
  "license",
  "license.md",
  "license.txt",
  "changelog.md",
  "history.md",
  "contributing.md",
  "code_of_conduct.md",
  "security.md",
  "authors",
  "authors.md",
  "patrons.md",
  "benchmarks.md",
  "sponsors.md",
  "notice",
  "funding.yml",
]);

/**
 * Pure path-based priority score (usable during tarball streaming before reading content).
 */
export function scorePath(filePath: string): number {
  const lower = filePath.toLowerCase();
  const segments = lower.split("/");
  const depth = segments.length - 1;
  const basename = segments[segments.length - 1] ?? "";
  const dotIdx = basename.lastIndexOf(".");
  const ext = dotIdx > 0 ? basename.slice(dotIdx) : "";

  let score = 0;

  if (HIGH_PRIORITY_FILES.has(lower) || HIGH_PRIORITY_FILES.has(basename)) {
    score += 100;
  }

  if (ENTRYPOINT_NAMES.has(basename)) {
    score += 60;
  }

  if (
    lower.startsWith("src/") ||
    lower.startsWith("app/") ||
    lower.startsWith("apps/") ||
    lower.startsWith("packages/") ||
    lower.startsWith("lib/") ||
    lower.startsWith("cmd/") ||
    lower.startsWith("internal/") ||
    lower.startsWith("pkg/") ||
    lower.startsWith("crates/")
  ) {
    score += 25;
  }

  score -= depth * 6;

  const isTestOrNonCore =
    lower.includes("__tests__") ||
    lower.includes(".test.") ||
    lower.includes(".spec.") ||
    basename.endsWith("_test.go") ||
    basename.endsWith("_test.py") ||
    basename.endsWith("_test.rs") ||
    (basename.startsWith("test_") && basename.endsWith(".py")) ||
    basename === "conftest.py" ||
    lower.startsWith("test/") ||
    lower.startsWith("tests/") ||
    lower.includes("/test/") ||
    lower.includes("/tests/") ||
    lower.startsWith("fixtures/") ||
    lower.startsWith("benchmarks/") ||
    lower.includes("/benchmarks/") ||
    lower.startsWith("benches/") ||
    lower.includes("/benches/") ||
    lower.startsWith("examples/") ||
    lower.startsWith("docs/");

  if (isTestOrNonCore) {
    score -= 45;
  } else if (ext && SOURCE_CODE_EXTENSIONS.has(ext)) {
    score += 20;
  }

  if (
    lower.startsWith(".github/") ||
    lower.startsWith(".circleci/") ||
    lower.startsWith(".gitlab")
  ) {
    score -= 30;
  }

  if (
    BOILERPLATE_META_FILES.has(basename) ||
    (basename.startsWith(".") &&
      !HIGH_PRIORITY_FILES.has(lower) &&
      !HIGH_PRIORITY_FILES.has(basename))
  ) {
    score -= 25;
  }

  return score;
}

const BARREL_FILENAMES = new Set([
  "index.ts",
  "index.tsx",
  "index.js",
  "index.mjs",
]);

const CONFIG_EXACT_BASENAMES = new Set([
  "package.json",
  "tsconfig.json",
  "jsconfig.json",
  "dockerfile",
  "makefile",
  "pyproject.toml",
  "requirements.txt",
  "cargo.toml",
  "go.mod",
  "gemfile",
  "composer.json",
  "turbo.json",
  "pnpm-workspace.yaml",
  "lerna.json",
  "nx.json",
  ".env.example",
  ".env.sample",
  ".env.template",
  ".env.dist",
  ".eslintrc",
  ".eslintrc.json",
  ".eslintrc.js",
  ".eslintrc.cjs",
  ".prettierrc",
  ".prettierrc.json",
  ".prettierrc.js",
]);

const CONFIG_BASENAME_PATTERNS = [
  /^tsconfig\..+\.json$/,
  /^next\.config\..+$/,
  /^vite\.config\..+$/,
  /^vitest\.config\..+$/,
  /^jest\.config\..+$/,
  /^webpack\.config\..+$/,
  /^rollup\.config\..+$/,
  /^tailwind\.config\..+$/,
  /^postcss\.config\..+$/,
  /^eslint\.config\..+$/,
  /^prettier\.config\..+$/,
  /^babel\.config\..+$/,
  /^docker-compose(\..+)?\.ya?ml$/,
  /^compose(\..+)?\.ya?ml$/,
  /^dockerfile(\..+)?$/,
  /^\.env(\..+)?$/,
];

const MAX_CONFIG_FILES = 6;

const PURE_REEXPORT_REGEX = /^export\s+(\*|\{|type\s+\{|type\s+\*).*from\s+["']/;

export function isTinyBarrelFile(file: RepoFile): boolean {
  const lower = file.path.toLowerCase();
  const basename = lower.split("/").pop() ?? "";
  if (!BARREL_FILENAMES.has(basename)) {
    return false;
  }

  const nonEmptyLines = file.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (nonEmptyLines.length === 0 || nonEmptyLines.length > 20) {
    return false;
  }

  let reExportLines = 0;
  let barrelLikeLines = 0;
  for (const line of nonEmptyLines) {
    if (PURE_REEXPORT_REGEX.test(line)) {
      reExportLines++;
      barrelLikeLines++;
    } else if (
      line.startsWith("//") ||
      line.startsWith("/*") ||
      line.startsWith("*") ||
      line.startsWith("*/")
    ) {
      barrelLikeLines++;
    }
  }

  return reExportLines > 0 && barrelLikeLines / nonEmptyLines.length >= 0.6;
}

export function isConfigOrManifestPath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const basename = lower.split("/").pop() ?? "";
  if (CONFIG_EXACT_BASENAMES.has(basename)) {
    return true;
  }
  return CONFIG_BASENAME_PATTERNS.some((pattern) => pattern.test(basename));
}

export function scoreFile(file: RepoFile): number {
  let score = scorePath(file.path);

  if (isTinyBarrelFile(file)) {
    score -= 80;
  }

  if (file.sizeBytes >= 200 && file.sizeBytes <= 60_000) {
    score += 15;
  } else if (file.sizeBytes > 90_000) {
    score -= 10;
  }

  return score;
}

export function formatWithLineNumbers(
  content: string,
  maxLines = 300
): { text: string; sentLines: number; totalLines: number } {
  const lines = content.split(/\r?\n/);
  const totalLines = lines.length;
  const sliced = lines.slice(0, maxLines);
  const formatted = sliced.map((line, i) => `${i + 1}: ${line}`).join("\n");
  if (totalLines > maxLines) {
    return {
      text: `${formatted}\n... (${totalLines - maxLines} more lines truncated)`,
      sentLines: sliced.length,
      totalLines,
    };
  }
  return {
    text: formatted,
    sentLines: sliced.length,
    totalLines,
  };
}

export function buildPackedRepoContext(
  allPaths: string[],
  files: Map<string, RepoFile>,
  maxChars = 70_000,
  maxFiles = 28
): {
  treeSummary: string;
  packedFiles: string;
  selectedPaths: string[];
  sentLineCounts: Map<string, number>;
} {
  const treeLines = allPaths.slice(0, 400);
  const treeSummary =
    allPaths.length > 400
      ? `${treeLines.join("\n")}\n... (${allPaths.length - 400} more files)`
      : treeLines.join("\n");

  const ranked = Array.from(files.values()).sort(
    (a, b) => scoreFile(b) - scoreFile(a)
  );

  const blocks: string[] = [];
  const selectedPaths: string[] = [];
  const sentLineCounts = new Map<string, number>();
  let usedChars = treeSummary.length;
  let configCount = 0;

  for (const file of ranked) {
    if (selectedPaths.length >= maxFiles) break;

    const isConfig = isConfigOrManifestPath(file.path);
    if (isConfig && configCount >= MAX_CONFIG_FILES) {
      continue;
    }

    const lineBudget = selectedPaths.length < 10 ? 300 : 180;
    const { text: numbered, sentLines } = formatWithLineNumbers(
      file.content,
      lineBudget
    );
    const block = `=== FILE: ${file.path} ===\n${numbered}\n`;

    if (usedChars + block.length > maxChars) {
      if (selectedPaths.length >= 10) break;
      continue;
    }

    blocks.push(block);
    selectedPaths.push(file.path);
    sentLineCounts.set(file.path, sentLines);
    usedChars += block.length;
    if (isConfig) {
      configCount++;
    }
  }

  // Fallback: if every file exceeded maxChars, include a safely truncated top file
  if (selectedPaths.length === 0 && ranked.length > 0) {
    const topFile = ranked[0]!;
    const availableChars = Math.max(2_000, maxChars - usedChars);
    const { text: numbered, sentLines } = formatWithLineNumbers(
      topFile.content,
      300
    );
    const truncated = numbered.slice(0, availableChars);
    const actualSentLines = Math.min(
      sentLines,
      Math.max(1, truncated.split("\n").length)
    );
    blocks.push(`=== FILE: ${topFile.path} ===\n${truncated}\n`);
    selectedPaths.push(topFile.path);
    sentLineCounts.set(topFile.path, actualSentLines);
  }

  return {
    treeSummary,
    packedFiles: blocks.join("\n"),
    selectedPaths,
    sentLineCounts,
  };
}
