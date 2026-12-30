import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeRepoMomentum, verifyGitStoryCommits } from "../ai/history";
import type { GitCommitSummary, GitReleaseSummary } from "../github/history";
import type { GitStoryResult } from "../schemas/walkthrough";

describe("verifyGitStoryCommits", () => {
  const realCommits: GitCommitSummary[] = [
    {
      sha: "a1b2c3d4e5f6789012345678901234567890abcd",
      shortSha: "a1b2c3d",
      message: "feat: add streaming walkthrough analyzer",
      authorName: "Alice",
      date: "2026-02-15T10:00:00Z",
      htmlUrl: "https://github.com/acme/repo/commit/a1b2c3d4e5f6789012345678901234567890abcd",
    },
    {
      sha: "deadbeef1234567890abcdef1234567890abcdef",
      shortSha: "deadbee",
      message: "chore: initial monorepo scaffold",
      authorName: "Bob",
      date: "2026-01-05T08:30:00Z",
      htmlUrl: "https://github.com/acme/repo/commit/deadbeef1234567890abcdef1234567890abcdef",
    },
  ];

  it("matches case-insensitive SHA prefixes, normalizes to shortSha, attaches htmlUrl, and renumbers eras", () => {
    const rawStory: GitStoryResult = {
      headline: "From scaffold to streaming analyzer",
      evolutionSummary: "The project started with a minimal scaffold and added real-time analysis.",
      momentum: "active",
      eras: [
        {
          eraNumber: 10,
          title: "Foundation",
          dateRange: "Jan 2026",
          narrative: "Initial monorepo setup.",
          keyDecisions: ["Adopted TypeScript monorepo"],
          milestoneCommits: [
            {
              sha: "  DEADBEEF1234 ",
              summary: "Created initial monorepo",
              verified: false,
            },
          ],
        },
        {
          eraNumber: 20,
          title: "Streaming Engine",
          dateRange: "Feb 2026",
          narrative: "Added streaming analysis.",
          keyDecisions: ["Used structured object streaming"],
          milestoneCommits: [
            {
              sha: "a1b2c3d",
              summary: "Launched streaming walkthrough",
              verified: false,
            },
          ],
        },
      ],
    };

    const { story, stats } = verifyGitStoryCommits(rawStory, realCommits);

    assert.equal(stats.totalMilestoneCommits, 2);
    assert.equal(stats.verifiedMilestoneCommits, 2);

    assert.equal(story.eras[0]?.eraNumber, 1);
    assert.equal(story.eras[1]?.eraNumber, 2);

    const firstCommit = story.eras[0]?.milestoneCommits[0];
    assert.equal(firstCommit?.sha, "deadbee");
    assert.equal(firstCommit?.verified, true);
    assert.equal(
      firstCommit?.htmlUrl,
      "https://github.com/acme/repo/commit/deadbeef1234567890abcdef1234567890abcdef"
    );

    const secondCommit = story.eras[1]?.milestoneCommits[0];
    assert.equal(secondCommit?.sha, "a1b2c3d");
    assert.equal(secondCommit?.verified, true);
    assert.equal(
      secondCommit?.htmlUrl,
      "https://github.com/acme/repo/commit/a1b2c3d4e5f6789012345678901234567890abcd"
    );
  });

  it("marks hallucinated or invalid SHAs as unverified and strips htmlUrl", () => {
    const rawStory: GitStoryResult = {
      headline: "Mixed commit references",
      evolutionSummary: "Contains both valid and hallucinated commit hashes.",
      momentum: "steady",
      eras: [
        {
          eraNumber: 3,
          title: "Mixed Era",
          dateRange: "Jan - Feb 2026",
          narrative: "Some real and some hallucinated commits.",
          keyDecisions: ["Kept commit verification strict"],
          milestoneCommits: [
            {
              sha: "9999999999",
              summary: "Hallucinated commit",
              htmlUrl: "https://github.com/acme/repo/commit/9999999999",
              verified: true,
            },
            {
              sha: "not-a-hex-sha",
              summary: "Invalid SHA format",
              htmlUrl: "https://example.com/bad",
              verified: true,
            },
            {
              sha: "a1b2c3d4e5",
              summary: "Real commit",
              verified: false,
            },
          ],
        },
      ],
    };

    const { story, stats } = verifyGitStoryCommits(rawStory, realCommits);

    assert.equal(stats.totalMilestoneCommits, 3);
    assert.equal(stats.verifiedMilestoneCommits, 1);
    assert.equal(story.eras[0]?.eraNumber, 1);

    const [hallucinated, invalidFmt, real] =
      story.eras[0]?.milestoneCommits ?? [];

    assert.equal(hallucinated?.verified, false);
    assert.equal(hallucinated?.htmlUrl, undefined);

    assert.equal(invalidFmt?.verified, false);
    assert.equal(invalidFmt?.htmlUrl, undefined);

    assert.equal(real?.verified, true);
    assert.equal(real?.sha, "a1b2c3d");
    assert.equal(
      real?.htmlUrl,
      "https://github.com/acme/repo/commit/a1b2c3d4e5f6789012345678901234567890abcd"
    );
  });

  it("deterministically anchors hallucinated era dateRange to verified commit timestamps in en and ar", () => {
    const dec2026Commits: GitCommitSummary[] = [
      {
        sha: "cafe1234567890abcdef1234567890abcdef1234",
        shortSha: "cafe123",
        message: "feat: launch v2 docs portal",
        authorName: "Alice",
        date: "2026-12-15T14:20:00Z",
        htmlUrl:
          "https://github.com/acme/repo/commit/cafe1234567890abcdef1234567890abcdef1234",
      },
    ];

    const hallucinatedStory: GitStoryResult = {
      headline: "V2 Launch",
      evolutionSummary: "Shipped the v2 docs portal.",
      momentum: "active",
      eras: [
        {
          eraNumber: 1,
          title: "V2 Docs Portal",
          dateRange: "Mid December 2024",
          narrative: "Introduced the new portal.",
          keyDecisions: ["Rebuilt layout"],
          milestoneCommits: [
            {
              sha: "cafe123",
              summary: "Launched v2 portal",
              verified: false,
            },
          ],
        },
        {
          eraNumber: 2,
          title: "Unverified Era With Hallucinated Year",
          dateRange: "Late 2024",
          narrative: "Fallback era with no verified commits.",
          keyDecisions: ["Cleaned up config"],
          milestoneCommits: [],
        },
      ],
    };

    const enResult = verifyGitStoryCommits(
      hallucinatedStory,
      dec2026Commits,
      "en"
    );
    const enDateRange = enResult.story.eras[0]?.dateRange ?? "";
    assert.ok(
      enDateRange.includes("2026"),
      `Expected English dateRange to include 2026, got "${enDateRange}"`
    );
    assert.ok(
      !enDateRange.includes("2024"),
      `Expected English dateRange not to include 2024, got "${enDateRange}"`
    );

    const enFallbackDateRange = enResult.story.eras[1]?.dateRange ?? "";
    assert.ok(
      enFallbackDateRange.includes("2026"),
      `Expected English fallback dateRange to include 2026, got "${enFallbackDateRange}"`
    );
    assert.ok(
      !enFallbackDateRange.includes("2024"),
      `Expected English fallback dateRange not to include 2024, got "${enFallbackDateRange}"`
    );

    const arResult = verifyGitStoryCommits(
      hallucinatedStory,
      dec2026Commits,
      "ar"
    );
    const arDateRange = arResult.story.eras[0]?.dateRange ?? "";
    assert.ok(
      arDateRange.includes("2026"),
      `Expected Arabic dateRange to include 2026, got "${arDateRange}"`
    );
    assert.ok(
      !arDateRange.includes("2024"),
      `Expected Arabic dateRange not to include 2024, got "${arDateRange}"`
    );

    const arFallbackDateRange = arResult.story.eras[1]?.dateRange ?? "";
    assert.ok(
      arFallbackDateRange.includes("2026"),
      `Expected Arabic fallback dateRange to include 2026, got "${arFallbackDateRange}"`
    );
    assert.ok(
      !arFallbackDateRange.includes("2024"),
      `Expected Arabic fallback dateRange not to include 2024, got "${arFallbackDateRange}"`
    );
  });

  it("preserves older release era dates when releases predate the recent 40-commit window", () => {
    const recentCommits: GitCommitSummary[] = [
      {
        sha: "aaaa111122223333444455556666777788889999",
        shortSha: "aaaa111",
        message: "fix: polish v3 release",
        authorName: "Alice",
        date: "2026-03-10T10:00:00Z",
        htmlUrl: "https://github.com/acme/repo/commit/aaaa111122223333444455556666777788889999",
      },
    ];
    const olderReleases: GitReleaseSummary[] = [
      {
        tagName: "v1.0.0",
        name: "Initial Release",
        publishedAt: "2022-06-01T00:00:00Z",
        body: "First public release",
        htmlUrl: "https://github.com/acme/repo/releases/tag/v1.0.0",
      },
    ];

    const storyWithOldReleaseEra: GitStoryResult = {
      headline: "Multi-year evolution",
      evolutionSummary: "Grew from v1.0.0 in 2022 to v3 in 2026.",
      momentum: "active",
      eras: [
        {
          eraNumber: 1,
          title: "Initial v1 Release",
          dateRange: "Jun 2022",
          narrative: "Shipped v1.0.0.",
          keyDecisions: [],
          milestoneCommits: [],
        },
      ],
    };

    const { story } = verifyGitStoryCommits(
      storyWithOldReleaseEra,
      recentCommits,
      "en",
      olderReleases
    );

    assert.equal(story.eras[0]?.dateRange, "Jun 2022");
  });

  it("corrects out-of-range Arabic-Indic years like ٢٠٢٤ in dateRange", () => {
    const commits2026: GitCommitSummary[] = [
      {
        sha: "bbbb111122223333444455556666777788889999",
        shortSha: "bbbb111",
        message: "feat: add arabic docs",
        authorName: "Omar",
        date: "2026-05-12T10:00:00Z",
        htmlUrl: "https://github.com/acme/repo/commit/bbbb111122223333444455556666777788889999",
      },
    ];

    const storyWithArabicDigits: GitStoryResult = {
      headline: "تطور المشروع",
      evolutionSummary: "إضافة التوثيق.",
      momentum: "active",
      eras: [
        {
          eraNumber: 1,
          title: "مرحلة سابقة",
          dateRange: "ديسمبر ٢٠٢٤",
          narrative: "سرد عام.",
          keyDecisions: [],
          milestoneCommits: [],
        },
      ],
    };

    const { story } = verifyGitStoryCommits(
      storyWithArabicDigits,
      commits2026,
      "ar"
    );

    const corrected = story.eras[0]?.dateRange ?? "";
    assert.ok(
      corrected.includes("2026"),
      `Expected Arabic-Indic 2024 to be corrected to 2026, got "${corrected}"`
    );
    assert.ok(!corrected.includes("٢٠٢٤"));
  });
});

describe("computeRepoMomentum", () => {
  const now = new Date("2026-06-01T00:00:00Z");

  function makeCommit(isoDate: string, idx: number): GitCommitSummary {
    return {
      sha: `${String(idx).padStart(7, "a")}000000000000000000000000000000000`,
      shortSha: String(idx).padStart(7, "a"),
      message: `commit ${idx}`,
      authorName: "Dev",
      date: isoDate,
      htmlUrl: `https://github.com/acme/repo/commit/${idx}`,
    };
  }

  function makeRelease(tag: string, isoDate: string): GitReleaseSummary {
    return {
      tagName: tag,
      name: tag,
      publishedAt: isoDate,
      body: "",
      htmlUrl: `https://github.com/acme/repo/releases/tag/${tag}`,
    };
  }

  it("returns early when there are no commits", () => {
    assert.equal(computeRepoMomentum([], [], 0, now), "early");
  });

  it("returns active when recent commits occurred within 30 days with high frequency", () => {
    const commits = [
      makeCommit("2026-05-30T00:00:00Z", 1),
      makeCommit("2026-05-25T00:00:00Z", 2),
      makeCommit("2026-05-20T00:00:00Z", 3),
      makeCommit("2026-05-15T00:00:00Z", 4),
    ];
    assert.equal(computeRepoMomentum(commits, [], 4, now), "active");
  });

  it("returns steady when last commit was within 120 days but not active", () => {
    const commits = [makeCommit("2026-04-01T00:00:00Z", 1)];
    assert.equal(computeRepoMomentum(commits, [], 5, now), "steady");
  });

  it("returns mature for older repos with >= 2 releases or >= 100 commits", () => {
    const oldCommits = [makeCommit("2025-01-01T00:00:00Z", 1)];
    const releases = [
      makeRelease("v1.0.0", "2024-01-01T00:00:00Z"),
      makeRelease("v2.0.0", "2025-01-01T00:00:00Z"),
    ];
    assert.equal(computeRepoMomentum(oldCommits, releases, 10, now), "mature");
    assert.equal(computeRepoMomentum(oldCommits, [], 150, now), "mature");
  });

  it("returns early for older small repos with <= 15 commits and no releases", () => {
    const oldCommits = [makeCommit("2025-01-01T00:00:00Z", 1)];
    assert.equal(computeRepoMomentum(oldCommits, [], 8, now), "early");
  });
});
