/**
 * Endereço público do site (usado em links de WhatsApp e na pré-visualização de compartilhamento).
 * No navegador vale o endereço que a pessoa está usando. No servidor: a variável SITE_URL, se você
 * criou uma (ex.: https://ajudemaria.com.br), ou o endereço de produção que a Vercel informa sozinha.
 */
function descobrir(): string {
  if (typeof window !== "undefined") return window.location.origin;
  const manual = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (manual) return manual.startsWith("http") ? manual : `https://${manual}`;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export const SITE_URL = descobrir();
