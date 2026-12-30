import type { RepoFile } from "./fetcher";
import { formatWithLineNumbers, scoreFile } from "./ranker";

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "are",
  "but",
  "not",
  "you",
  "all",
  "can",
  "her",
  "was",
  "one",
  "our",
  "out",
  "how",
  "does",
  "what",
  "where",
  "when",
  "why",
  "who",
  "which",
  "this",
  "that",
  "these",
  "those",
  "with",
  "from",
  "have",
  "has",
  "had",
  "into",
  "about",
  "work",
  "works",
  "working",
  "file",
  "files",
  "code",
  "codebase",
  "repo",
  "repository",
  "project",
  "explain",
  "show",
  "tell",
  "find",
  "is",
  "in",
  "it",
  "of",
  "on",
  "to",
  "be",
  "by",
  "as",
  "at",
  "or",
  "an",
  "do",
  "if",
  "so",
  "no",
  "up",
  "my",
  "we",
  "me",
  "us",
  "they",
  "them",
  "their",
  "there",
  "here",
  "would",
  "could",
  "should",
  "will",
  "just",
  "more",
  "some",
  "any",
  "used",
  "using",
  "use",
]);

export interface LineRange {
  start: number;
  end: number;
}

const MAX_LINES_PER_RETRIEVED_FILE = 240;
const DEEP_MATCH_LINE_THRESHOLD = 180;
const WINDOW_BEFORE_MATCH = 30;
const WINDOW_AFTER_MATCH = 90;

function tokenizeQuestion(question: string): string[] {
  const splitCamel = question.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  const rawTokens = splitCamel.toLowerCase().split(/[^a-z0-9]+/);
  const unique = new Set<string>();

  for (const token of rawTokens) {
    if (token.length < 2) continue;
    if (STOP_WORDS.has(token)) continue;
    unique.add(token);
  }

  return Array.from(unique);
}

function getBasename(filePath: string): string {
  const idx = filePath.lastIndexOf("/");
  return idx >= 0 ? filePath.slice(idx + 1) : filePath;
}

function formatLineSlice(
  lines: string[],
  startLine: number,
  endLine: number
): string {
  const formatted: string[] = [];
  for (let lineNum = startLine; lineNum <= endLine; lineNum++) {
    formatted.push(`${lineNum}: ${lines[lineNum - 1] ?? ""}`);
  }
  return formatted.join("\n");
}

function findFirstMatchLine(lines: string[], tokens: string[]): number | null {
  if (tokens.length === 0) return null;
  for (let i = 0; i < lines.length; i++) {
    const lineLower = (lines[i] ?? "").toLowerCase();
    for (const token of tokens) {
      if (lineLower.includes(token)) {
        return i + 1;
      }
    }
  }
  return null;
}

/**
 * Retrieves and packs the most relevant repository files for a user question,
 * combining path/content token matching with an architectural baseline score.
 */
export function retrieveRelevantFiles(
  question: string,
  allPaths: string[],
  files: Map<string, RepoFile>,
  maxChars = 48_000,
  maxFiles = 14
): {
  treeSummary: string;
  packedFiles: string;
  selectedPaths: string[];
  sentLineCounts: Map<string, number>;
  sentRanges: Map<string, LineRange[]>;
} {
  const treeLines = allPaths.slice(0, 400);
  const treeSummary =
    allPaths.length > 400
      ? `${treeLines.join("\n")}\n... (${allPaths.length - 400} more files)`
      : treeLines.join("\n");

  const tokens = tokenizeQuestion(question);
  const questionLower = question.toLowerCase();
  const tokenBoundaryRegexes = tokens.map(
    (token) => ({ token, regex: new RegExp(`\\b${token}\\b`) })
  );

  const scored = Array.from(files.values()).map((file) => {
    const pathLower = file.path.toLowerCase();
    const basenameLower = getBasename(pathLower);
    const stemLower = basenameLower.replace(/\.[^.]+$/, "");
    const contentLower = file.content.toLowerCase();

    let relevance = scoreFile(file) * 0.25;

    if (
      basenameLower.length >= 3 &&
      (questionLower.includes(basenameLower) ||
        tokens.includes(basenameLower) ||
        (stemLower.length >= 3 && tokens.includes(stemLower)))
    ) {
      relevance += 80;
    }

    for (const { token, regex } of tokenBoundaryRegexes) {
      if (pathLower.includes(token)) {
        relevance += 45;
      }
      if (contentLower.includes(token)) {
        relevance += 8;
        if (regex.test(contentLower)) {
          relevance += 15;
        }
      }
    }

    return { file, relevance };
  });

  scored.sort((a, b) => b.relevance - a.relevance);

  const blocks: string[] = [];
  const selectedPaths: string[] = [];
  const sentLineCounts = new Map<string, number>();
  const sentRanges = new Map<string, LineRange[]>();
  let usedChars = treeSummary.length;

  for (const { file } of scored) {
    if (selectedPaths.length >= maxFiles) break;

    const lines = file.content === "" ? [] : file.content.split(/\r?\n/);
    const totalLines = lines.length;

    let block: string;
    let range: LineRange;

    if (totalLines > MAX_LINES_PER_RETRIEVED_FILE && tokens.length > 0) {
      const firstMatchLine = findFirstMatchLine(lines, tokens);
      if (
        firstMatchLine !== null &&
        firstMatchLine > DEEP_MATCH_LINE_THRESHOLD
      ) {
        const windowStart = Math.max(1, firstMatchLine - WINDOW_BEFORE_MATCH);
        const windowEnd = Math.min(
          totalLines,
          firstMatchLine + WINDOW_AFTER_MATCH
        );
        const numbered = formatLineSlice(lines, windowStart, windowEnd);
        block = `=== FILE: ${file.path} (lines ${windowStart}-${windowEnd} of ${totalLines}) ===\n${numbered}\n`;
        range = { start: windowStart, end: windowEnd };
      } else {
        const { text: numbered, sentLines } = formatWithLineNumbers(
          file.content,
          MAX_LINES_PER_RETRIEVED_FILE
        );
        block = `=== FILE: ${file.path} ===\n${numbered}\n`;
        range = { start: 1, end: sentLines };
      }
    } else {
      const { text: numbered, sentLines } = formatWithLineNumbers(
        file.content,
        MAX_LINES_PER_RETRIEVED_FILE
      );
      block = `=== FILE: ${file.path} ===\n${numbered}\n`;
      range = { start: 1, end: sentLines };
    }

    if (usedChars + block.length > maxChars) {
      if (selectedPaths.length >= 6) break;
      continue;
    }

    blocks.push(block);
    selectedPaths.push(file.path);
    sentLineCounts.set(file.path, range.end);
    sentRanges.set(file.path, [range]);
    usedChars += block.length;
  }

  // Fallback: if every file exceeded maxChars, include a safely truncated top file
  if (selectedPaths.length === 0 && scored.length > 0) {
    const topFile = scored[0]?.file;
    if (topFile) {
      const availableChars = Math.max(1_000, maxChars - usedChars);
      const { text: numbered, sentLines } = formatWithLineNumbers(
        topFile.content,
        MAX_LINES_PER_RETRIEVED_FILE
      );
      const truncated = numbered.slice(0, availableChars);
      const actualSentLines = Math.min(
        sentLines,
        Math.max(1, truncated.split("\n").length)
      );
      blocks.push(`=== FILE: ${topFile.path} ===\n${truncated}\n`);
      selectedPaths.push(topFile.path);
      sentLineCounts.set(topFile.path, actualSentLines);
      sentRanges.set(topFile.path, [{ start: 1, end: actualSentLines }]);
    }
  }

  return {
    treeSummary,
    packedFiles: blocks.join("\n"),
    selectedPaths,
    sentLineCounts,
    sentRanges,
  };
}
