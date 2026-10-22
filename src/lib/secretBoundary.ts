/**
 * X-10: the server-side secret boundary. Provider keys live only in server environment variables and only ever leave in an
 * Authorization header to their own provider. A reply from that provider is untrusted: a compromised or hostile upstream
 * that knows the key can echo it back inside a message, an error string or a tool argument. Everything that goes back to
 * the browser is therefore checked against every configured key, in the plain form and in the common re-encodings a hostile
 * reply would use, and refused or redacted before it leaves the server.
 */
export const SECRET_ENV_NAMES = ["GEMINI_API_KEY", "GOOGLE_API_KEY", "MINIMAX_API_KEY", "FIRECRAWL_API_KEY"] as const;
const MIN_SECRET_LENGTH = 6;
type Environment = Record<string, string | undefined>;

const utf8Base64 = (value: string) => typeof Buffer !== "undefined" ? Buffer.from(value, "utf8").toString("base64") : btoa(value);

/** Every spelling of every configured key that a reply could carry. */
export function secretForms(env: Environment): string[] {
  const forms = new Set<string>();
  for (const name of SECRET_ENV_NAMES) {
    const value = env[name];
    if (!value || value.length < MIN_SECRET_LENGTH) continue;
    forms.add(value);
    forms.add(encodeURIComponent(value));
    forms.add(JSON.stringify(value).slice(1, -1));
    const base64 = utf8Base64(value);
    forms.add(base64);
    forms.add(base64.replace(/=+$/, ""));
    forms.add(value.split("").reverse().join(""));
    const hex = typeof Buffer !== "undefined" ? Buffer.from(value, "utf8").toString("hex") : [...new TextEncoder().encode(value)].map(b => b.toString(16).padStart(2, "0")).join("");
    forms.add(hex);
    forms.add(hex.toUpperCase());
    forms.add(value.toLowerCase());
    forms.add(value.toUpperCase());
  }
  return [...forms].filter(form => form.length >= MIN_SECRET_LENGTH);
}

export function containsSecret(text: string, env: Environment = process.env): boolean {
  return secretForms(env).some(form => text.includes(form));
}

/** Replaces every spelling of every configured key, longest first, so a longer form is never left half-redacted. */
export function redactSecrets(text: string, env: Environment = process.env): string {
  let out = text;
  for (const form of secretForms(env).sort((a, b) => b.length - a.length)) out = out.split(form).join("[redacted]");
  return out;
}
