import { NotificationChannel } from "@prisma/client";

// ---------------------------------------------------------------------------
// Delivery providers. Nothing is hard wired: each channel works as soon as its
// environment variables are set, and fails with a clear message until then.
//
// EMAIL     SMTP_HOST, SMTP_PORT (587), SMTP_SECURE (true/false), SMTP_USER, SMTP_PASS,
//           SMTP_FROM            (needs the `nodemailer` package: npm i nodemailer)
// SMS       SMS_API_URL, SMS_API_KEY, SMS_SENDER_ID (optional)
// WHATSAPP  WHATSAPP_API_URL, WHATSAPP_API_KEY
//
// SMS / WhatsApp call the URL with  POST { to, message, from }  and
// Authorization: Bearer <key>. Change `postJson` below to match the provider
// that is finally chosen (Twilio, BulkSMS, Meta Cloud API ...).
// ---------------------------------------------------------------------------

export type ProviderMessage = {
  channel: NotificationChannel;
  recipient: string;
  subject?: string | null;
  body: string;
};

export type ProviderResult = { providerRef: string | null };

const env = (key: string) => process.env[key]?.trim() || "";

const sendEmail = async (message: ProviderMessage): Promise<ProviderResult> => {
  const host = env("SMTP_HOST");
  const from = env("SMTP_FROM") || env("SMTP_USER");

  if (!host || !from) {
    throw new Error("Email is not configured (set SMTP_HOST, SMTP_FROM, SMTP_USER and SMTP_PASS)");
  }

  let nodemailer: any;

  try {
    const moduleName = "nodemailer";
    const loaded: any = await import(moduleName);
    nodemailer = loaded.default ?? loaded;
  } catch {
    throw new Error("The nodemailer package is not installed (run: npm i nodemailer)");
  }

  const transporter = nodemailer.createTransport({
    host,
    port: Number(env("SMTP_PORT") || 587),
    secure: env("SMTP_SECURE") === "true",
    auth: env("SMTP_USER") ? { user: env("SMTP_USER"), pass: env("SMTP_PASS") } : undefined,
  });

  const info = await transporter.sendMail({
    from,
    to: message.recipient,
    subject: message.subject || "Shipment update",
    text: message.body,
  });

  return { providerRef: info?.messageId ?? null };
};

const postJson = async (
  urlKey: string,
  tokenKey: string,
  label: string,
  message: ProviderMessage,
): Promise<ProviderResult> => {
  const url = env(urlKey);

  if (!url) {
    throw new Error(`${label} is not configured (set ${urlKey} and ${tokenKey})`);
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(env(tokenKey) ? { Authorization: `Bearer ${env(tokenKey)}` } : {}),
    },
    body: JSON.stringify({
      to: message.recipient,
      message: message.body,
      from: env("SMS_SENDER_ID") || undefined,
    }),
  });

  if (!response.ok) {
    throw new Error(`${label} provider answered ${response.status}`);
  }

  const data: any = await response.json().catch(() => null);

  return { providerRef: data?.id ?? data?.messageId ?? data?.sid ?? null };
};

export const sendThroughProvider = async (message: ProviderMessage): Promise<ProviderResult> => {
  switch (message.channel) {
    case NotificationChannel.EMAIL:
      return sendEmail(message);
    case NotificationChannel.SMS:
      return postJson("SMS_API_URL", "SMS_API_KEY", "SMS", message);
    case NotificationChannel.WHATSAPP:
      return postJson("WHATSAPP_API_URL", "WHATSAPP_API_KEY", "WhatsApp", message);
    default:
      throw new Error("Unsupported channel");
  }
};
