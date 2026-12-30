/** Which advertised features are switched on in this deployment. Marketing pages label the rest "coming soon". */
export const whatsappLive = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
export const aiLive = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** Marks a feature label "(coming soon)" when its service is not connected yet. In a list, only the feature itself is marked. */
export function soon(label: string) {
  const wa = !whatsappLive();
  const ai = !aiLive();
  if (!label.includes(",")) {
    return (wa && /WhatsApp bot|Boss on WhatsApp|WhatsApp automation/.test(label)) || (ai && /AI Assistant/.test(label)) ? `${label} (coming soon)` : label;
  }
  let out = label;
  if (ai) out = out.replace(/AI Assistant/g, "AI Assistant (coming soon)");
  if (wa) out = out.replace(/WhatsApp bot|Boss on WhatsApp|WhatsApp automation/g, (m) => `${m} (coming soon)`);
  return out;
}
