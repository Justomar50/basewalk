import path from "node:path";
import type { RepoFile } from "../github/fetcher";

export interface ModuleEdge {
  from: string;
  to: string;
  count: number;
}

const MAX_EDGES = 30;

const JS_TS_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
]);

const CONTAINER_DIRS = new Set([
  "apps",
  "packages",
  "services",
  "libs",
  "modules",
  "crates",
  "cmd",
  "internal",
  "pkg",
]);

const SOURCE_ROOT_DIRS = new Set(["src", "lib", "app"]);

function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/^\.?\//, "");
}

function getExtension(filePath: string): string {
  const normalized = normalizePath(filePath);
  const slashIdx = normalized.lastIndexOf("/");
  const base = slashIdx >= 0 ? normalized.slice(slashIdx + 1) : normalized;
  const dotIdx = base.lastIndexOf(".");
  return dotIdx >= 0 ? base.slice(dotIdx).toLowerCase() : "";
}

function toModuleBucket(filePath: string): string {
  const normalized = normalizePath(filePath);
  const segments = normalized.split("/").filter((s) => s.length > 0);
  if (segments.length <= 1) {
    return "root";
  }

  const first = segments[0] ?? "";
  const second = segments[1] ?? "";

  if (CONTAINER_DIRS.has(first)) {
    if (segments.length >= 3 && second) {
      return `${first}/${second}`;
    }
    return first;
  }

  if (SOURCE_ROOT_DIRS.has(first)) {
    if (segments.length >= 3 && second) {
      return `${first}/${second}`;
    }
    return first;
  }

  return first;
}

function toDirectoryModuleBucket(dirPath: string): string {
  const normalized = normalizePath(dirPath).replace(/\/+$/, "");
  if (!normalized || normalized === ".") {
    return "root";
  }
  const segments = normalized.split("/").filter((s) => s.length > 0);
  if (segments.length === 0) return "root";

  const first = segments[0] ?? "";
  const second = segments[1] ?? "";

  if (CONTAINER_DIRS.has(first)) {
    if (segments.length >= 2 && second) {
      return `${first}/${second}`;
    }
    return first;
  }

  if (SOURCE_ROOT_DIRS.has(first)) {
    if (segments.length >= 2 && second) {
      return `${first}/${second}`;
    }
    return first;
  }

  return first;
}

function buildWorkspacePackageMap(
  files: Map<string, RepoFile>
): Map<string, string> {
  const map = new Map<string, string>();

  for (const [rawPath, file] of files.entries()) {
    const normalized = normalizePath(rawPath);
    if (normalized !== "package.json" && !normalized.endsWith("/package.json")) {
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(file.content);
    } catch {
      continue;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      continue;
    }

    const name = (parsed as Record<string, unknown>).name;
    if (typeof name !== "string" || !name.trim()) continue;

    const dir = path.posix.dirname(normalized);
    if (dir === ".") continue;

    map.set(name.trim(), toDirectoryModuleBucket(dir));
  }

  return map;
}

function extractGoModuleName(files: Map<string, RepoFile>): string | null {
  for (const [rawPath, file] of files.entries()) {
    const normalized = normalizePath(rawPath);
    if (normalized === "go.mod" || normalized.endsWith("/go.mod")) {
      const match = /^module\s+(\S+)/m.exec(file.content);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
  }
  return null;
}

function extractJsTsSpecifiers(content: string): string[] {
  const specifiers: string[] = [];
  const patterns: RegExp[] = [
    /(?:^|[\n;])\s*import\s+(?:[\s\S]*?\s+from\s+)?["']([^"'\r\n]+)["']/g,
    /(?:^|[\n;])\s*export\s+(?:[\s\S]*?\s+from\s+)["']([^"'\r\n]+)["']/g,
    /\brequire\s*\(\s*["']([^"'\r\n]+)["']\s*\)/g,
    /\bimport\s*\(\s*["']([^"'\r\n]+)["']\s*\)/g,
  ];

  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null = pattern.exec(content);
    while (match !== null) {
      if (match[1]) {
        specifiers.push(match[1]);
      }
      match = pattern.exec(content);
    }
  }

  return specifiers;
}

function resolveJsTsTarget(
  fromFile: string,
  specifier: string,
  workspacePackages: Map<string, string>,
  knownBuckets: Set<string>
): string | null {
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    const fromDir = path.posix.dirname(fromFile);
    const resolved = path.posix.normalize(path.posix.join(fromDir, specifier));
    if (resolved.startsWith("..")) {
      return null;
    }
    return toModuleBucket(resolved);
  }

  for (const [pkgName, bucket] of workspacePackages.entries()) {
    if (specifier === pkgName || specifier.startsWith(`${pkgName}/`)) {
      return bucket;
    }
  }

  if (specifier.startsWith("@/")) {
    const rest = specifier.slice(2);
    const fromParts = fromFile.split("/");
    let candidatePath = `src/${rest}`;
    if (
      fromParts.length >= 2 &&
      CONTAINER_DIRS.has(fromParts[0] ?? "") &&
      fromParts[1]
    ) {
      candidatePath = `${fromParts[0]}/${fromParts[1]}/src/${rest}`;
    }
    const bucket = toModuleBucket(candidatePath);
    if (knownBuckets.has(bucket)) {
      return bucket;
    }
  }

  return null;
}

function extractPythonTargets(
  fromFile: string,
  content: string,
  knownTopDirs: Set<string>
): string[] {
  const targets: string[] = [];
  const fromDir = path.posix.dirname(fromFile);

  const fromPattern = /^\s*from\s+(\.+[A-Za-z0-9_.]*|[A-Za-z0-9_.]+)\s+import\b/gm;
  let match: RegExpExecArray | null = fromPattern.exec(content);
  while (match !== null) {
    const mod = match[1] ?? "";
    if (mod.startsWith(".")) {
      const dotMatch = /^(\.+)(.*)$/.exec(mod);
      if (dotMatch) {
        const dots = (dotMatch[1] ?? ".").length;
        const remainder = (dotMatch[2] ?? "").replace(/\./g, "/");
        const upLevels = Math.max(0, dots - 1);
        const prefix = upLevels > 0 ? "../".repeat(upLevels) : "./";
        const resolved = path.posix.normalize(
          path.posix.join(fromDir, prefix, remainder || "index")
        );
        if (!resolved.startsWith("..")) {
          targets.push(toModuleBucket(resolved));
        }
      }
    } else if (mod) {
      const asPath = mod.replace(/\./g, "/");
      const topDir = asPath.split("/")[0] ?? "";
      if (knownTopDirs.has(topDir)) {
        targets.push(toModuleBucket(asPath));
      }
    }
    match = fromPattern.exec(content);
  }

  const importPattern = /^\s*import\s+([A-Za-z0-9_.,\s]+)$/gm;
  match = importPattern.exec(content);
  while (match !== null) {
    const clause = match[1] ?? "";
    for (const part of clause.split(",")) {
      const cleaned = part.trim().split(/\s+as\s+/i)[0]?.trim() ?? "";
      if (!cleaned) continue;
      const asPath = cleaned.replace(/\./g, "/");
      const topDir = asPath.split("/")[0] ?? "";
      if (knownTopDirs.has(topDir)) {
        targets.push(toModuleBucket(asPath));
      }
    }
    match = importPattern.exec(content);
  }

  return targets;
}

function extractGoTargets(
  content: string,
  goModuleName: string | null,
  knownTopDirs: Set<string>
): string[] {
  const targets: string[] = [];
  const rawPaths: string[] = [];

  const singleImport = /^\s*import\s+(?:[A-Za-z0-9_.]+\s+)?"([^"\r\n]+)"/gm;
  let match: RegExpExecArray | null = singleImport.exec(content);
  while (match !== null) {
    if (match[1]) rawPaths.push(match[1]);
    match = singleImport.exec(content);
  }

  const blockImport = /import\s*\(([\s\S]*?)\)/g;
  match = blockImport.exec(content);
  while (match !== null) {
    const body = match[1] ?? "";
    const lineQuote = /"([^"\r\n]+)"/g;
    let qMatch: RegExpExecArray | null = lineQuote.exec(body);
    while (qMatch !== null) {
      if (qMatch[1]) rawPaths.push(qMatch[1]);
      qMatch = lineQuote.exec(body);
    }
    match = blockImport.exec(content);
  }

  for (const importPath of rawPaths) {
    if (goModuleName && importPath.startsWith(`${goModuleName}/`)) {
      const rel = importPath.slice(goModuleName.length + 1);
      targets.push(toDirectoryModuleBucket(rel));
    } else {
      const topDir = importPath.split("/")[0] ?? "";
      if (knownTopDirs.has(topDir)) {
        targets.push(toDirectoryModuleBucket(importPath));
      }
    }
  }

  return targets;
}

function extractRustTargets(fromFile: string, content: string): string[] {
  const targets: string[] = [];
  const fromParts = fromFile.split("/");
  const cratePrefix =
    fromParts.length >= 2 && CONTAINER_DIRS.has(fromParts[0] ?? "") && fromParts[1]
      ? `${fromParts[0]}/${fromParts[1]}/src`
      : "src";

  const crateUsePattern = /^\s*(?:pub\s+)?use\s+crate::([A-Za-z0-9_]+)/gm;
  let match: RegExpExecArray | null = crateUsePattern.exec(content);
  while (match !== null) {
    if (match[1]) {
      targets.push(toModuleBucket(`${cratePrefix}/${match[1]}/mod.rs`));
    }
    match = crateUsePattern.exec(content);
  }

  return targets;
}

export function extractModuleImportGraph(files: Map<string, RepoFile>): {
  edges: ModuleEdge[];
  summary: string;
} {
  const workspacePackages = buildWorkspacePackageMap(files);
  const goModuleName = extractGoModuleName(files);

  const knownBuckets = new Set<string>();
  const knownTopDirs = new Set<string>();

  for (const rawPath of files.keys()) {
    const normalized = normalizePath(rawPath);
    knownBuckets.add(toModuleBucket(normalized));
    const segments = normalized.split("/");
    if (segments.length >= 2 && segments[0]) {
      knownTopDirs.add(segments[0]);
    }
  }

  const edgeCounts = new Map<string, number>();

  const recordEdge = (from: string, to: string | null): void => {
    if (!to || from === to) return;
    const key = `${from}\0${to}`;
    edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
  };

  for (const [rawPath, file] of files.entries()) {
    const normalized = normalizePath(rawPath);
    const ext = getExtension(normalized);
    const fromBucket = toModuleBucket(normalized);

    if (JS_TS_EXTENSIONS.has(ext)) {
      const specifiers = extractJsTsSpecifiers(file.content);
      for (const spec of specifiers) {
        const target = resolveJsTsTarget(
          normalized,
          spec,
          workspacePackages,
          knownBuckets
        );
        recordEdge(fromBucket, target);
      }
    } else if (ext === ".py") {
      const targets = extractPythonTargets(normalized, file.content, knownTopDirs);
      for (const target of targets) {
        recordEdge(fromBucket, target);
      }
    } else if (ext === ".go") {
      const targets = extractGoTargets(file.content, goModuleName, knownTopDirs);
      for (const target of targets) {
        recordEdge(fromBucket, target);
      }
    } else if (ext === ".rs") {
      const targets = extractRustTargets(normalized, file.content);
      for (const target of targets) {
        recordEdge(fromBucket, target);
      }
    }
  }

  const edges: ModuleEdge[] = Array.from(edgeCounts.entries())
    .map(([key, count]) => {
      const [from, to] = key.split("\0");
      return { from: from ?? "", to: to ?? "", count };
    })
    .filter((edge) => edge.from.length > 0 && edge.to.length > 0)
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      const fromCmp = a.from.localeCompare(b.from);
      return fromCmp !== 0 ? fromCmp : a.to.localeCompare(b.to);
    })
    .slice(0, MAX_EDGES);

  const summary = edges
    .map(
      (edge) =>
        `${edge.from} -> ${edge.to} (${edge.count} ${edge.count === 1 ? "import" : "imports"})`
    )
    .join("\n");

  return { edges, summary };
}
