export const BYOK_STORAGE_KEY = "basewalk_byok_gemini_key";

export function readStoredByokApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(BYOK_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function localizeApiErrorMessage(
  message: string,
  code: string | undefined,
  isRtl: boolean
): string {
  if (!isRtl) return message;
  switch (code) {
    case "MISSING_API_KEY":
      return "لم يتم العثور على مفتاح Gemini API. أضف مفتاحك للمتابعة.";
    case "INVALID_API_KEY":
      return "مفتاح Gemini API غير صالح أو منتهي الصلاحية. راجع المفتاح وحاول مرة أخرى.";
    case "REPO_NOT_FOUND":
      return "تعذر العثور على هذا المشروع، أو أنه مشروع خاص (Private).";
    case "RATE_LIMITED":
      return "تجاوزت الحد المسموح للطلبات مؤقتاً. حاول مرة أخرى بعد قليل.";
    case "GITHUB_RATE_LIMIT":
      return "تم تجاوز حد طلبات GitHub API مؤقتاً. أضف GITHUB_TOKEN أو حاول لاحقاً.";
    case "AI_QUOTA_EXCEEDED":
      return "انتهت حصة مزود الذكاء الاصطناعي مؤقتاً. حاول مرة أخرى بعد قليل.";
    case "AI_PROVIDER_UNAVAILABLE":
      return "خوادم الذكاء الاصطناعي تحت ضغط مرتفع حالياً. حاول مرة أخرى بعد ثوانٍ.";
    case "REPO_TOO_LARGE":
      return "حجم المشروع أكبر من الحد الأقصى المسموح به للتحليل.";
    case "EMPTY_REPO":
      return "لا يحتوي هذا المشروع على ملفات كافية للتحليل.";
    case "ARCHIVE_LIMIT_EXCEEDED":
      return "حجم ملفات المشروع يتجاوز الحد الأقصى المسموح به.";
    case "GITHUB_AUTH_ERROR":
      return "رمز GITHUB_TOKEN غير صالح.";
    case "GITHUB_FETCH_ERROR":
      return "تعذر جلب ملفات المشروع من GitHub. حاول مرة أخرى.";
    case "MODEL_NOT_FOUND":
      return "نموذج Gemini المحدد غير متوفر حالياً. راجع إعداد GEMINI_MODEL.";
    case "INVALID_REPO_URL":
      return "رابط مشروع GitHub غير صالح.";
    case "INVALID_CHAT_INPUT":
      return "اكتب سؤالاً واضحاً للمتابعة.";
    case "ANALYSIS_ABORTED":
      return "انتهت مهلة التحليل أو تم إلغاؤه. حاول مرة أخرى.";
    default:
      if (/failed to fetch|network/i.test(message)) {
        return "حدث خطأ في الاتصال بالشبكة. تأكد من اتصالك وحاول مرة أخرى.";
      }
      if (/failed to start repository/i.test(message)) {
        return "تعذر بدء تحليل المشروع. حاول مرة أخرى.";
      }
      if (/failed to analyze repository/i.test(message)) {
        return "تعذر تحليل المشروع حالياً. حاول مرة أخرى بعد قليل.";
      }
      return "حدث خطأ غير متوقع أثناء تنفيذ الطلب. حاول مرة أخرى.";
  }
}
