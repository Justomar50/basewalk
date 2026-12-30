export type BasewalkErrorCode =
  | "INVALID_REPO_URL"
  | "REPO_NOT_FOUND"
  | "REPO_TOO_LARGE"
  | "GITHUB_RATE_LIMIT"
  | "GITHUB_AUTH_ERROR"
  | "GITHUB_FETCH_ERROR"
  | "MISSING_API_KEY"
  | "INVALID_API_KEY"
  | "EMPTY_REPO"
  | "ARCHIVE_LIMIT_EXCEEDED"
  | "ANALYSIS_ABORTED"
  | "INVALID_CHAT_INPUT";

export class BasewalkError extends Error {
  readonly statusCode: number;
  readonly code: BasewalkErrorCode;

  constructor(message: string, statusCode: number, code: BasewalkErrorCode) {
    super(message);
    this.name = "BasewalkError";
    this.statusCode = statusCode;
    this.code = code;
  }
}
