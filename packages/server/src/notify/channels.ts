import type { Config } from '../config.ts';

/** Somewhere turn alerts can be sent. To add one, write a function like these and list it in `channelsFrom`. */
export interface Channel {
  name: string;
  send(text: string): Promise<void>;
}

async function post(url: string, body: unknown): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export const telegram = (token: string, chatId: string): Channel => ({
  name: 'Telegram',
  send: (text) => post(`https://api.telegram.org/bot${token}/sendMessage`, { chat_id: chatId, text }),
});

export const slack = (webhookUrl: string): Channel => ({
  name: 'Slack',
  send: (text) => post(webhookUrl, { text }),
});

export function channelsFrom(config: Pick<Config, 'telegram' | 'slackWebhook'>): Channel[] {
  return [
    ...(config.telegram ? [telegram(config.telegram.token, config.telegram.chatId)] : []),
    ...(config.slackWebhook ? [slack(config.slackWebhook)] : []),
  ];
}
