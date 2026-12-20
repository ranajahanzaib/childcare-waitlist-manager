import nodemailer from "nodemailer";
export async function sendReminder(to: string, body: string, key: string) {
  if (!process.env.SMTP_HOST) {
    if (process.env.NODE_ENV === "production")
      throw Error("SMTP_HOST is required for email delivery");
    console.log("Local email adapter delivered reminder", key);
    return;
  }
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined,
  });
  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject: "Waitlist reminder",
    text: body,
    messageId: `<${key}@waitlist-managed>`,
  });
}
