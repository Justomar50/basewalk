import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BasewalkError } from "../errors";
import { parseGitHubRepoInput } from "../github/url";

describe("parseGitHubRepoInput", () => {
  it("parses shorthand owner/repo", () => {
    const res = parseGitHubRepoInput("honojs/hono");
    assert.deepEqual(res, {
      owner: "honojs",
      repo: "hono",
      fullName: "honojs/hono",
      url: "https://github.com/honojs/hono",
    });
  });

  it("parses full GitHub URLs with .git and trailing slashes", () => {
    const res = parseGitHubRepoInput("https://github.com/vercel/next.js.git/");
    assert.equal(res.owner, "vercel");
    assert.equal(res.repo, "next.js");
    assert.equal(res.fullName, "vercel/next.js");
  });

  it("rejects path traversal in shorthand and URLs", () => {
    const maliciousInputs = [
      "../user",
      "foo/..",
      "./repo",
      "owner/.",
      "https://github.com/..%2fuser/repo",
      "https://github.com/%2e%2e/user",
      "https://evil.com/owner/repo",
      "javascript://github.com/owner/repo",
      "-badowner/repo",
    ];

    for (const input of maliciousInputs) {
      assert.throws(
        () => parseGitHubRepoInput(input),
        (err: unknown) =>
          err instanceof BasewalkError &&
          err.statusCode === 400 &&
          err.code === "INVALID_REPO_URL",
        `Expected rejection for: ${input}`
      );
    }
  });
});
