import { parseGitHubRepoInput } from "@basewalk/core";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

interface RouteContext {
  params: Promise<{ owner: string; repo: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const { owner, repo } = await context.params;

  let parsed: { owner: string; repo: string; fullName: string };
  try {
    parsed = parseGitHubRepoInput(`${owner}/${repo}`);
  } catch {
    return NextResponse.json(
      { error: "Invalid GitHub repository path." },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(request.url);
  const theme = searchParams.get("theme") === "light" ? "light" : "dark";
  const lang = searchParams.get("lang") === "ar" ? "ar" : "en";

  const leftLabel = lang === "ar" ? "Basewalk" : "Basewalk";
  const rightLabel =
    lang === "ar" ? "جولة الكود" : "Walk Codebase";

  const leftWidth = 88;
  const rightWidth = lang === "ar" ? 86 : 104;
  const totalWidth = leftWidth + rightWidth;

  const isLight = theme === "light";
  const leftBg = isLight ? "#FAF9F6" : "#101216";
  const rightBg = isLight ? "#B85A14" : "#DF7627";
  const leftText = isLight ? "#131417" : "#F4F3EF";
  const rightText = isLight ? "#FFFFFF" : "#0B0C0E";
  const borderColor = isLight ? "#D8D4CA" : "#262A34";
  const markColor = isLight ? "#B85A14" : "#E8833A";

  const ariaLabel = escapeXml(
    `${leftLabel}: ${rightLabel} (${parsed.fullName})`
  );

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="24" viewBox="0 0 ${totalWidth} 24" role="img" aria-label="${ariaLabel}">
  <title>${ariaLabel}</title>
  <clipPath id="bw-badge-clip">
    <rect width="${totalWidth}" height="24" rx="5" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#bw-badge-clip)">
    <rect width="${leftWidth}" height="24" fill="${leftBg}"/>
    <rect x="${leftWidth}" width="${rightWidth}" height="24" fill="${rightBg}"/>
  </g>
  <rect x="0.5" y="0.5" width="${totalWidth - 1}" height="23" rx="4.5" fill="none" stroke="${borderColor}"/>
  <g transform="translate(8, 5) scale(0.58)" fill="none">
    <path d="M3.5 6.5L8.75 4.25L15.25 6.75L20.5 4.5V17.5L15.25 19.75L8.75 17.25L3.5 19.5V6.5Z" stroke="${markColor}" stroke-width="1.8" stroke-linejoin="round" opacity="0.78"/>
    <path d="M5.5 17.5L9.5 11.5L14.5 13L18.5 6.5" stroke="${markColor}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="5.5" cy="17.5" r="2.1" fill="${markColor}"/>
    <circle cx="18.5" cy="6.5" r="2.1" fill="${markColor}"/>
  </g>
  <g font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="11" font-weight="600">
    <text x="27" y="15.5" fill="${leftText}">${escapeXml(leftLabel)}</text>
    <text x="${leftWidth + rightWidth / 2}" y="15.5" text-anchor="middle" fill="${rightText}">${escapeXml(rightLabel)}</text>
  </g>
</svg>`;

  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
