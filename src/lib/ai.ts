/**
 * The app runs fully without any AI. Set AI_ENABLED=true (and an API key) to turn on the optional
 * current-affairs triage. When off, no LLM code is loaded and no API key is read.
 */
export function isAiEnabled() {
  const v = (process.env.AI_ENABLED ?? "").trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}
