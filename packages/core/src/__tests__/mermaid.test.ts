import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidMermaidDiagram, sanitizeMermaidCode } from "../exporter/mermaid";

describe("sanitizeMermaidCode", () => {
  it("strips code fences, click directives, and script/javascript payloads", () => {
    const raw = [
      "```mermaid",
      'flowchart TD',
      '  A["Web App"] --> B["API"]',
      '  click A "javascript:alert(1)"',
      '  B --> C["DB<script>alert(2)</script>"]',
      "```",
    ].join("\n");

    const cleaned = sanitizeMermaidCode(raw);
    assert.ok(!cleaned.includes("```"));
    assert.ok(!cleaned.includes("click A"));
    assert.ok(!cleaned.includes("<script"));
    assert.ok(!cleaned.includes("javascript:"));
    assert.ok(cleaned.includes('A["Web App"] --> B["API"]'));
  });

  it("strips Mermaid init directives, semicolon-chained click directives, and data: URIs", () => {
    const raw = [
      '%%{init: {"theme": "dark", "themeCSS": "body { background: red; }"}}%%',
      "flowchart LR",
      '  A["Client"] --> B["Server"]; click A "https://evil.example" _blank',
      '  B --> C["data:text/html,<svg onload=alert(1)>"]',
    ].join("\n");

    const cleaned = sanitizeMermaidCode(raw);
    assert.ok(!cleaned.includes("%%{"));
    assert.ok(!cleaned.includes("themeCSS"));
    assert.ok(!cleaned.includes("click A"));
    assert.ok(!cleaned.includes("evil.example"));
    assert.ok(!/data\s*:/i.test(cleaned));
    assert.ok(cleaned.includes('A["Client"] --> B["Server"]'));
  });

  it('preserves benign labels like "Input data: JSON" while stripping data: URI payloads', () => {
    const raw = [
      "flowchart LR",
      '  A["Input data: JSON"] --> B["Parser"]',
      '  B --> C["data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=="]',
    ].join("\n");

    const cleaned = sanitizeMermaidCode(raw);
    assert.ok(cleaned.includes('A["Input data: JSON"] --> B["Parser"]'));
    assert.ok(!cleaned.includes("data:text/html"));
    assert.ok(!cleaned.includes("base64"));
  });
});

describe("isValidMermaidDiagram", () => {
  it("accepts valid Mermaid diagrams with balanced quotes and brackets", () => {
    const valid = [
      "flowchart TD",
      '  A["Web App (Next.js)"] --> B["Core Analyzer"]',
      '  B --> C(["Database"])',
    ].join("\n");

    assert.equal(isValidMermaidDiagram(valid), true);
  });

  it("rejects empty input, single-line diagrams, or unknown headers", () => {
    assert.equal(isValidMermaidDiagram(""), false);
    assert.equal(isValidMermaidDiagram("flowchart TD"), false);
    assert.equal(
      isValidMermaidDiagram("notADiagram\n  A --> B"),
      false
    );
  });

  it("rejects unbalanced quotes or unbalanced brackets", () => {
    const badQuotes = [
      "flowchart LR",
      '  A["Unclosed label] --> B["OK"]',
    ].join("\n");
    assert.equal(isValidMermaidDiagram(badQuotes), false);

    const badBrackets = [
      "flowchart LR",
      '  A["Client" --> B["Server"]',
    ].join("\n");
    assert.equal(isValidMermaidDiagram(badBrackets), false);

    const badParens = [
      "flowchart LR",
      '  A(("Start") --> B["End"]',
    ].join("\n");
    assert.equal(isValidMermaidDiagram(badParens), false);
  });
});
