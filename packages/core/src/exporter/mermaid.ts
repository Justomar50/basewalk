/**
 * Sanitizes LLM-generated Mermaid diagram source before rendering:
 * - Strips surrounding markdown code fences
 * - Removes Mermaid `%%{...}%%` init directives (prevents themeCSS injection)
 * - Removes Mermaid `click` directives (standalone and semicolon-chained)
 * - Strips `<script>` tags, `javascript:` and `data:` URI schemes
 */
export function sanitizeMermaidCode(raw: string): string {
  const withoutFences = raw
    .trim()
    .replace(/^```(?:mermaid)?\s*\r?\n?/i, "")
    .replace(/\r?\n?```\s*$/i, "")
    .replace(/%%\{[\s\S]*?\}%%/g, "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");

  return withoutFences
    .split(/\r?\n/)
    .filter((line) => !/^\s*click\s+/i.test(line))
    .map((line) =>
      line
        .replace(/;\s*click\s+[^;]*/gi, "")
        .replace(/<script/gi, "")
        .replace(/javascript\s*:/gi, "")
        .replace(/data\s*:\s*(?:text|application|image|audio|video)\/[^\s"']*/gi, "")
        .replace(/data\s*:\s*[^;\s"']*;base64[^\s"']*/gi, "")
    )
    .join("\n")
    .trim();
}

const VALID_MERMAID_HEADER =
  /^(?:flowchart|graph|sequenceDiagram|stateDiagram(?:-v2)?|classDiagram|erDiagram)\b/;

/**
 * Performs structural validation on a sanitized Mermaid diagram:
 * - Non-empty and starts with a supported Mermaid diagram header
 * - Contains at least 2 non-empty lines
 * - Has balanced double quotes on every line
 * - Has balanced `[` `]` and `(` `)` across node definitions (outside quoted labels)
 */
export function isValidMermaidDiagram(code: string): boolean {
  const trimmed = code.trim();
  if (!trimmed) return false;

  const nonEmptyLines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("%%"));

  if (nonEmptyLines.length < 2) {
    return false;
  }

  const header = nonEmptyLines[0] ?? "";
  if (!VALID_MERMAID_HEADER.test(header)) {
    return false;
  }

  let squareDepth = 0;
  let parenDepth = 0;

  for (const line of nonEmptyLines) {
    let inQuotes = false;
    let escaped = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];

      if (escaped) {
        escaped = false;
        continue;
      }

      if (ch === "\\" && inQuotes) {
        escaped = true;
        continue;
      }

      if (ch === '"') {
        inQuotes = !inQuotes;
        continue;
      }

      if (inQuotes) continue;

      if (ch === "[") {
        squareDepth++;
      } else if (ch === "]") {
        squareDepth--;
        if (squareDepth < 0) return false;
      } else if (ch === "(") {
        parenDepth++;
      } else if (ch === ")") {
        parenDepth--;
        if (parenDepth < 0) return false;
      }
    }

    if (inQuotes) {
      return false;
    }
  }

  return squareDepth === 0 && parenDepth === 0;
}
