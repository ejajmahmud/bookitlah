/** Which advertised features are switched on in this deployment. Marketing pages label the rest "coming soon". */
export const whatsappLive = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
export const aiLive = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** Adds "(coming soon)" to a feature label whose service is not connected yet. */
export function soon(label: string) {
  const wa = /WhatsApp bot|Boss on WhatsApp/.test(label) && !whatsappLive();
  const ai = /AI Assistant/.test(label) && !aiLive();
  return wa || ai ? `${label} (coming soon)` : label;
}
