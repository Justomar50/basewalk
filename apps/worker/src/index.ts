import { Worker } from "bullmq";
import IORedis from "ioredis";
import { analyzeRepository } from "@basewalk/core";
import { saveCachedWalkthrough } from "@basewalk/db";
import { z } from "zod";

export const ANALYSIS_QUEUE_NAME = "basewalk-analysis";

const AnalysisJobPayloadSchema = z.object({
  jobId: z.string().min(1),
  owner: z.string().min(1),
  repo: z.string().min(1),
  language: z.enum(["en", "ar"]).default("en"),
  audienceMode: z.enum(["beginner", "developer", "founder"]).default("beginner"),
});

export type AnalysisJobPayload = z.infer<typeof AnalysisJobPayloadSchema>;

const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });

connection.on("error", (err) => {
  console.error("[basewalk-worker] Redis connection error:", err.message);
});

const worker = new Worker<AnalysisJobPayload>(
  ANALYSIS_QUEUE_NAME,
  async (job) => {
    const parsed = AnalysisJobPayloadSchema.safeParse(job.data);
    if (!parsed.success) {
      throw new Error(
        `Invalid job payload: ${parsed.error.issues[0]?.message ?? "unknown error"}`
      );
    }

    const { jobId, owner, repo, language, audienceMode } = parsed.data;
    console.log(
      `[basewalk-worker] Processing ${owner}/${repo} (${language}, ${audienceMode}) -- jobId=${jobId}`
    );

    const result = await analyzeRepository({
      repoUrl: `${owner}/${repo}`,
      language,
      audienceMode,
    });

    await saveCachedWalkthrough(result, audienceMode);

    return {
      status: "completed",
      commitSha: result.metadata.latestCommitSha,
      verifiedCitations: result.stats.verifiedCitations,
      totalCitations: result.stats.totalCitations,
    };
  },
  { connection, concurrency: 2 }
);

worker.on("completed", (job) => {
  console.log(`[basewalk-worker] Completed job ${job.id}`);
});

worker.on("failed", (job, err) => {
  console.error(`[basewalk-worker] Job ${job?.id} failed:`, err);
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[basewalk-worker] Received ${signal}, shutting down gracefully...`);
  try {
    await worker.close();
    await connection.quit();
  } finally {
    process.exit(0);
  }
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

console.log(`[basewalk-worker] Listening on queue "${ANALYSIS_QUEUE_NAME}"`);
