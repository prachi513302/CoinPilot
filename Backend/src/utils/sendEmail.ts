
import "../config/env.js";
import nodemailer from "nodemailer";

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

function createTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT) || 587;

  if (!host || !user || !pass) {
    throw new Error(
      "SMTP is not configured. Check SMTP_HOST, SMTP_USER, and SMTP_PASS.",
    );
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });
}

let transporter: ReturnType<typeof createTransporter> | null = null;

function getTransporter() {
  if (!transporter) {
    transporter = createTransporter();
  }

  return transporter;
}

// Verify Brevo SMTP connection
export const verifyEmailConnection = async (): Promise<void> => {
  try {
    await getTransporter().verify();
    console.log("Brevo SMTP connection successful!");
  } catch (error) {
    console.error("Brevo SMTP connection failed:", error);
  }
};

// Send email
export const sendEmail = async ({
  to,
  subject,
  html,
}: EmailOptions): Promise<void> => {
  const from = process.env.SMTP_FROM_EMAIL?.trim();

  if (!from) {
    throw new Error("SMTP_FROM_EMAIL is not configured.");
  }

  try {
    const info = await getTransporter().sendMail({
      from,
      to,
      subject,
      html,
    });

    console.log("Email sent successfully:", info.messageId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("525") && message.includes("Unauthorized IP")) {
      console.error(
        "Email sending failed: Brevo SMTP rejected this machine's IP address (525 5.7.1 Unauthorized IP address). Add your current public IP under Brevo -> Security -> Authorized IPs (or disable IP restriction for SMTP)."
      );
    } else {
      console.error("Email sending failed:", error);
    }
    throw error;
  }
};
