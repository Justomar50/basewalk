import type { RepoFile } from "../github/fetcher";

export interface DeterministicRepoFacts {
  packageManagers: string[];
  scripts: Array<{ file: string; name: string; command: string }>;
  engines: string[];
  dockerServices: string[];
  dockerfileHints: string[];
  makeTargets: string[];
  envVars: string[];
  factSourceFiles: string[];
}

const MAX_SCRIPTS_PER_PACKAGE_JSON = 12;
const MAX_DOCKERFILE_HINTS_PER_FILE = 12;
const MAX_PROMPT_CHARS = 3500;

const ENV_EXAMPLE_BASENAMES = new Set([
  ".env.example",
  ".env.sample",
  ".env.template",
  ".env.dist",
]);

const MAKE_SPECIAL_TARGETS = new Set([
  ".PHONY",
  ".DEFAULT",
  ".SILENT",
  ".SUFFIXES",
  ".PRECIOUS",
  ".INTERMEDIATE",
  ".SECONDARY",
  ".SECONDEXPANSION",
  ".DELETE_ON_ERROR",
  ".IGNORE",
  ".LOW_RESOLUTION_TIME",
  ".EXPORT_ALL_VARIABLES",
  ".NOTPARALLEL",
  ".ONESHELL",
  ".POSIX",
]);

const SOURCE_ENV_PATTERNS: RegExp[] = [
  /\bprocess\.env\.([A-Z][A-Z0-9_]{1,60})\b/g,
  /\bprocess\.env\[["']([A-Z][A-Z0-9_]{1,60})["']\]/g,
  /\bimport\.meta\.env\.([A-Z][A-Z0-9_]{1,60})\b/g,
  /\bos\.environ(?:\.get)?\(\s*["']([A-Z][A-Z0-9_]{1,60})["']/g,
  /\bos\.environ\[["']([A-Z][A-Z0-9_]{1,60})["']\]/g,
  /\bos\.getenv\(\s*["']([A-Z][A-Z0-9_]{1,60})["']/g,
  /\bos\.Getenv\(\s*["']([A-Z][A-Z0-9_]{1,60})["']/g,
  /\benv::var\(\s*["']([A-Z][A-Z0-9_]{1,60})["']/g,
];

const DANGEROUS_SHELL_PATTERNS: RegExp[] = [
  /\bcurl\b[^|\r\n]*\|\s*(?:sudo\s+)?(?:env\s+)?(?:ba|z)?sh\b/i,
  /\bwget\b[^|\r\n]*\|\s*(?:sudo\s+)?(?:env\s+)?(?:ba|z)?sh\b/i,
  /\brm\s+(?:-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|-r\s+-f|-f\s+-r)\b/,
  /\beval\s+["']?\$/,
  /\bmkfs(?:\.[a-z0-9]+)?\b/i,
  /\bdd\s+if=/i,
];

function getBasename(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  const idx = normalized.lastIndexOf("/");
  return idx >= 0 ? normalized.slice(idx + 1) : normalized;
}

function parsePackageJson(
  filePath: string,
  content: string,
  packageManagers: Set<string>,
  engines: Set<string>,
  scripts: Array<{ file: string; name: string; command: string }>
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return;
  }

  const record = parsed as Record<string, unknown>;

  if (
    typeof record.packageManager === "string" &&
    record.packageManager.trim().length > 0
  ) {
    packageManagers.add(record.packageManager.trim());
  }

  if (
    record.engines &&
    typeof record.engines === "object" &&
    !Array.isArray(record.engines)
  ) {
    for (const [key, val] of Object.entries(
      record.engines as Record<string, unknown>
    )) {
      if (typeof val === "string" && val.trim().length > 0) {
        engines.add(`${key}: ${val.trim()}`);
      }
    }
  }

  if (
    record.scripts &&
    typeof record.scripts === "object" &&
    !Array.isArray(record.scripts)
  ) {
    let count = 0;
    for (const [name, cmd] of Object.entries(
      record.scripts as Record<string, unknown>
    )) {
      if (count >= MAX_SCRIPTS_PER_PACKAGE_JSON) break;
      if (typeof cmd === "string" && cmd.trim().length > 0) {
        scripts.push({
          file: filePath,
          name: name.trim(),
          command: cmd.trim(),
        });
        count++;
      }
    }
  }
}

function parseDockerfile(
  content: string,
  dockerfileHints: Set<string>,
  envVars: Set<string>
): void {
  const lines = content.split(/\r?\n/);
  let hintCount = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const match = /^(FROM|ENV|EXPOSE|CMD)\s+(.+)$/i.exec(line);
    if (!match) continue;

    const directive = (match[1] ?? "").toUpperCase();
    const rest = (match[2] ?? "").trim();
    if (!rest) continue;

    if (hintCount < MAX_DOCKERFILE_HINTS_PER_FILE) {
      const compact = `${directive} ${rest}`.slice(0, 140);
      dockerfileHints.add(compact);
      hintCount++;
    }

    if (directive === "ENV") {
      const keyMatch = /^([A-Z][A-Z0-9_]{1,60})(?:=|\s+)/.exec(rest);
      if (keyMatch && keyMatch[1]) {
        envVars.add(keyMatch[1]);
      }
    }
  }
}

function parseDockerCompose(content: string, dockerServices: Set<string>): void {
  const lines = content.split(/\r?\n/);
  let inServices = false;
  let serviceIndent: number | null = null;

  for (const rawLine of lines) {
    if (!rawLine.trim() || rawLine.trim().startsWith("#")) {
      continue;
    }

    const indentMatch = /^(\s*)/.exec(rawLine);
    const indent = indentMatch && indentMatch[1] ? indentMatch[1].length : 0;
    const trimmed = rawLine.trim();

    if (!inServices) {
      if (indent === 0 && /^services\s*:\s*(?:#.*)?$/.test(trimmed)) {
        inServices = true;
        serviceIndent = null;
      }
      continue;
    }

    if (indent === 0) {
      inServices = false;
      serviceIndent = null;
      continue;
    }

    if (serviceIndent === null) {
      serviceIndent = indent;
    }

    if (indent === serviceIndent) {
      const keyMatch = /^([A-Za-z0-9_.-]+)\s*:/.exec(trimmed);
      if (keyMatch && keyMatch[1]) {
        dockerServices.add(keyMatch[1]);
      }
    }
  }
}

function parseMakefile(content: string, makeTargets: Set<string>): void {
  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    if (!rawLine || rawLine.startsWith("\t") || rawLine.startsWith(" ")) {
      continue;
    }
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = /^([A-Za-z0-9_.-]+)\s*:(?!=)/.exec(trimmed);
    if (!match || !match[1]) continue;

    const target = match[1];
    if (target.startsWith(".") || MAKE_SPECIAL_TARGETS.has(target)) {
      continue;
    }
    makeTargets.add(target);
  }
}

function parseEnvExampleFile(content: string, envVars: Set<string>): void {
  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = /^(?:export\s+)?([A-Z][A-Z0-9_]{1,60})\s*=/.exec(trimmed);
    if (match && match[1]) {
      envVars.add(match[1]);
    }
  }
}

function extractEnvVarsFromSource(content: string, envVars: Set<string>): void {
  for (const pattern of SOURCE_ENV_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null = pattern.exec(content);
    while (match !== null) {
      if (match[1]) {
        envVars.add(match[1]);
      }
      match = pattern.exec(content);
    }
  }
}

export function extractDeterministicRepoFacts(
  files: Map<string, RepoFile>
): DeterministicRepoFacts {
  const packageManagers = new Set<string>();
  const engines = new Set<string>();
  const dockerServices = new Set<string>();
  const dockerfileHints = new Set<string>();
  const makeTargets = new Set<string>();
  const envVars = new Set<string>();
  const factSourceFiles = new Set<string>();
  const rawScripts: Array<{ file: string; name: string; command: string }> = [];

  for (const [filePath, file] of files.entries()) {
    const basename = getBasename(filePath);
    const lowerBase = basename.toLowerCase();

    if (lowerBase === "package.json") {
      factSourceFiles.add(filePath);
      parsePackageJson(
        filePath,
        file.content,
        packageManagers,
        engines,
        rawScripts
      );
    } else if (lowerBase === "dockerfile" || /^dockerfile\..+$/.test(lowerBase)) {
      factSourceFiles.add(filePath);
      parseDockerfile(file.content, dockerfileHints, envVars);
    } else if (
      lowerBase === "docker-compose.yml" ||
      lowerBase === "docker-compose.yaml" ||
      lowerBase === "compose.yml" ||
      lowerBase === "compose.yaml"
    ) {
      factSourceFiles.add(filePath);
      parseDockerCompose(file.content, dockerServices);
    } else if (lowerBase === "makefile" || lowerBase === "gnumakefile") {
      factSourceFiles.add(filePath);
      parseMakefile(file.content, makeTargets);
    } else if (lowerBase === "pyproject.toml") {
      factSourceFiles.add(filePath);
      if (/\[tool\.poetry\]/i.test(file.content)) {
        packageManagers.add("poetry");
      } else if (/\[tool\.uv\]/i.test(file.content)) {
        packageManagers.add("uv");
      } else {
        packageManagers.add("python/pyproject");
      }
    } else if (lowerBase === "requirements.txt") {
      factSourceFiles.add(filePath);
      packageManagers.add("pip");
    } else if (lowerBase === "cargo.toml") {
      factSourceFiles.add(filePath);
      packageManagers.add("cargo");
    } else if (lowerBase === "go.mod") {
      factSourceFiles.add(filePath);
      packageManagers.add("go");
    } else if (ENV_EXAMPLE_BASENAMES.has(lowerBase)) {
      factSourceFiles.add(filePath);
      parseEnvExampleFile(file.content, envVars);
    }

    extractEnvVarsFromSource(file.content, envVars);
  }

  const seenScripts = new Set<string>();
  const scripts: Array<{ file: string; name: string; command: string }> = [];
  rawScripts.sort((a, b) => {
    const fileCmp = a.file.localeCompare(b.file);
    return fileCmp !== 0 ? fileCmp : a.name.localeCompare(b.name);
  });
  for (const s of rawScripts) {
    const key = `${s.file}\0${s.name}`;
    if (!seenScripts.has(key)) {
      seenScripts.add(key);
      scripts.push(s);
    }
  }

  return {
    packageManagers: Array.from(packageManagers).sort(),
    scripts,
    engines: Array.from(engines).sort(),
    dockerServices: Array.from(dockerServices).sort(),
    dockerfileHints: Array.from(dockerfileHints).sort(),
    makeTargets: Array.from(makeTargets).sort(),
    envVars: Array.from(envVars).sort(),
    factSourceFiles: Array.from(factSourceFiles).sort(),
  };
}

export function formatDeterministicFactsForPrompt(
  facts: DeterministicRepoFacts
): string {
  const hasAnyFact =
    facts.packageManagers.length > 0 ||
    facts.scripts.length > 0 ||
    facts.engines.length > 0 ||
    facts.dockerServices.length > 0 ||
    facts.dockerfileHints.length > 0 ||
    facts.makeTargets.length > 0 ||
    facts.envVars.length > 0 ||
    facts.factSourceFiles.length > 0;

  if (!hasAnyFact) {
    return "";
  }

  const lines: string[] = [
    "=== DETERMINISTIC REPO FACTS (VERIFIED BY PARSER) ===",
  ];

  if (facts.factSourceFiles.length > 0) {
    lines.push(`Fact source files: ${facts.factSourceFiles.join(", ")}`);
  }
  if (facts.packageManagers.length > 0) {
    lines.push(`Package managers: ${facts.packageManagers.join(", ")}`);
  }
  if (facts.engines.length > 0) {
    lines.push(`Engines: ${facts.engines.join(", ")}`);
  }
  if (facts.scripts.length > 0) {
    lines.push("Scripts:");
    for (const s of facts.scripts) {
      lines.push(`- [${s.file}] ${s.name}: ${s.command}`);
    }
  }
  if (facts.dockerServices.length > 0) {
    lines.push(`Docker services: ${facts.dockerServices.join(", ")}`);
  }
  if (facts.dockerfileHints.length > 0) {
    lines.push("Dockerfile hints:");
    for (const hint of facts.dockerfileHints) {
      lines.push(`- ${hint}`);
    }
  }
  if (facts.makeTargets.length > 0) {
    lines.push(`Make targets: ${facts.makeTargets.join(", ")}`);
  }
  if (facts.envVars.length > 0) {
    lines.push(`Environment variables: ${facts.envVars.join(", ")}`);
  }

  const output: string[] = [];
  let totalChars = 0;
  const truncationNotice = "... (truncated for prompt budget)";

  for (const line of lines) {
    const addition = output.length === 0 ? line.length : line.length + 1;
    if (totalChars + addition + truncationNotice.length + 1 > MAX_PROMPT_CHARS) {
      output.push(truncationNotice);
      break;
    }
    output.push(line);
    totalChars += addition;
  }

  return output.join("\n");
}

export function isDangerousShellCommand(command: string): boolean {
  const trimmed = command.trim();
  if (!trimmed) return false;
  return DANGEROUS_SHELL_PATTERNS.some((pattern) => pattern.test(trimmed));
}
