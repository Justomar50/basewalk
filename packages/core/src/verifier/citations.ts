import type { RepoFile } from "../github/fetcher";
import { isDangerousShellCommand } from "../parsers/repo-facts";
import type {
  Citation,
  LLMCitation,
  LLMWalkthroughResult,
  WalkthroughResult,
} from "../schemas/walkthrough";

export interface VerifyWalkthroughOptions {
  knownEnvVars?: Set<string>;
  factSourceFiles?: Set<string>;
}

const BLOCKED_COMMAND_NOTE =
  "Blocked potentially unsafe shell command; inspect source config manually.";

function normalizePath(filePath: string): string {
  return filePath.trim().replace(/^\.\/+/, "").replace(/^\/+/, "");
}

function findRepoFile(
  rawPath: string,
  files: Map<string, RepoFile>,
  lowerIndex: Map<string, RepoFile>
): RepoFile | undefined {
  const normalized = normalizePath(rawPath);
  const exact = files.get(normalized);
  if (exact) return exact;
  return lowerIndex.get(normalized.toLowerCase());
}

function verifyCitation(
  citation: Citation | LLMCitation,
  files: Map<string, RepoFile>,
  lowerIndex: Map<string, RepoFile>,
  sentLineCounts?: Map<string, number>
): Citation {
  const repoFile = findRepoFile(citation.filePath, files, lowerIndex);
  if (!repoFile) {
    return {
      filePath: normalizePath(citation.filePath),
      startLine: citation.startLine,
      endLine: citation.endLine,
      snippet: undefined,
      verified: false,
    };
  }

  // Handle empty files honestly
  if (repoFile.content === "") {
    if (sentLineCounts) {
      const sentMax = sentLineCounts.get(repoFile.path);
      if (sentMax === undefined || sentMax < 1) {
        return {
          filePath: repoFile.path,
          startLine: citation.startLine,
          endLine: citation.endLine,
          snippet: undefined,
          verified: false,
        };
      }
    }
    const validEmpty = citation.startLine === 1 && citation.endLine === 1;
    return {
      filePath: repoFile.path,
      startLine: citation.startLine,
      endLine: citation.endLine,
      snippet: validEmpty ? "" : undefined,
      verified: validEmpty,
    };
  }

  const lines = repoFile.content.split(/\r?\n/);
  const totalLines = lines.length;

  // Reject reversed or out-of-bounds ranges strictly (no overshoot tolerance)
  if (
    citation.startLine < 1 ||
    citation.endLine < citation.startLine ||
    citation.startLine > totalLines ||
    citation.endLine > totalLines
  ) {
    return {
      filePath: repoFile.path,
      startLine: citation.startLine,
      endLine: citation.endLine,
      snippet: undefined,
      verified: false,
    };
  }

  // If we know exactly which lines were sent to the LLM, ensure the citation was actually inspected
  let sentMax: number | undefined;
  if (sentLineCounts) {
    sentMax = sentLineCounts.get(repoFile.path);
    if (
      sentMax === undefined ||
      citation.startLine > sentMax ||
      citation.endLine > sentMax
    ) {
      return {
        filePath: repoFile.path,
        startLine: citation.startLine,
        endLine: citation.endLine,
        snippet: undefined,
        verified: false,
      };
    }
  }

  // Keep snippets readable (at most 45 lines per citation) and never exceed sent lines
  const clampedEnd = Math.min(
    citation.endLine,
    totalLines,
    sentMax ?? totalLines,
    citation.startLine + 44
  );
  const snippet = lines.slice(citation.startLine - 1, clampedEnd).join("\n");

  // Reject 100%-whitespace-only snippets on non-empty files
  if (snippet.trim().length === 0) {
    return {
      filePath: repoFile.path,
      startLine: citation.startLine,
      endLine: citation.endLine,
      snippet: undefined,
      verified: false,
    };
  }

  const truncated = citation.endLine > clampedEnd;

  return {
    filePath: repoFile.path,
    startLine: citation.startLine,
    endLine: clampedEnd,
    snippet,
    verified: true,
    ...(truncated
      ? { requestedEndLine: citation.endLine, truncated: true }
      : {}),
  };
}

/**
 * Verifies every LLM-generated citation against actual repository files,
 * extracts exact source snippets, validates setup metadata and shell commands,
 * and computes verification stats.
 */
export function verifyWalkthroughCitations(
  result: WalkthroughResult | LLMWalkthroughResult,
  files: Map<string, RepoFile>,
  sentLineCounts?: Map<string, number>,
  options?: VerifyWalkthroughOptions
): {
  walkthrough: WalkthroughResult;
  stats: { totalCitations: number; verifiedCitations: number };
} {
  const lowerIndex = new Map<string, RepoFile>();
  for (const [path, file] of files.entries()) {
    lowerIndex.set(path.toLowerCase(), file);
  }

  let totalCitations = 0;
  let verifiedCitations = 0;

  const verifiedSteps = result.tourSteps.map((step, index) => {
    const verifiedList = step.citations.map((c) => {
      totalCitations++;
      const checked = verifyCitation(c, files, lowerIndex, sentLineCounts);
      if (checked.verified) verifiedCitations++;
      return checked;
    });

    // Prefer verified citations first so the UI highlights grounded code
    verifiedList.sort((a, b) => Number(b.verified) - Number(a.verified));

    return {
      ...step,
      stepNumber: index + 1,
      citations: verifiedList,
    };
  });

  const restrictSourceFiles = Boolean(
    sentLineCounts || options?.factSourceFiles
  );
  const validSourceFiles = result.setupGuide.sourceFiles
    .map((p) => findRepoFile(p, files, lowerIndex)?.path)
    .filter((p): p is string => {
      if (!p) return false;
      if (!restrictSourceFiles) return true;
      return Boolean(
        sentLineCounts?.has(p) || options?.factSourceFiles?.has(p)
      );
    });

  const verifiedEnvVars = result.setupGuide.envVars.map((env) => {
    if (!options?.knownEnvVars) {
      return env;
    }
    return {
      ...env,
      verified: options.knownEnvVars.has(env.name),
    };
  });

  const safeSetupSteps = result.setupGuide.steps.map((step) => {
    if (step.command && isDangerousShellCommand(step.command)) {
      const existingNotes = step.notes?.trim();
      return {
        ...step,
        command: undefined,
        notes: existingNotes
          ? `${existingNotes} ${BLOCKED_COMMAND_NOTE}`
          : BLOCKED_COMMAND_NOTE,
      };
    }
    return step;
  });

  const validatedUserJourney = result.story.userJourney.map((item) => {
    if (
      item.linkedTourStep !== undefined &&
      (item.linkedTourStep < 1 || item.linkedTourStep > verifiedSteps.length)
    ) {
      return {
        ...item,
        linkedTourStep: undefined,
      };
    }
    return item;
  });

  return {
    walkthrough: {
      ...result,
      story: {
        ...result.story,
        userJourney: validatedUserJourney,
      },
      tourSteps: verifiedSteps,
      setupGuide: {
        ...result.setupGuide,
        envVars: verifiedEnvVars,
        steps: safeSetupSteps,
        sourceFiles: Array.from(new Set(validSourceFiles)),
      },
    },
    stats: { totalCitations, verifiedCitations },
  };
}
