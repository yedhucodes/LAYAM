/** Request a larger Google-hosted album image only where it is displayed large. */
export function getLargeCoverArtUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (!/^(?:[a-z0-9-]+\.)?googleusercontent\.com$/.test(parsed.hostname)) {
      return url;
    }

    const resized = parsed.pathname
      .replace(/=w\d+-h\d+(?=-|$)/, "=w640-h640")
      .replace(/=s\d+(?=-|$)/, "=s640");
    if (resized === parsed.pathname) return url;
    parsed.pathname = resized;
    return parsed.toString();
  } catch {
    return url;
  }
}
