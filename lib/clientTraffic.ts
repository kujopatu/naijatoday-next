export function isAutomatedCrawler(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /bot|crawler|spider|facebookexternalhit|meta-webindexer|facebot|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp/i.test(navigator.userAgent);
}
