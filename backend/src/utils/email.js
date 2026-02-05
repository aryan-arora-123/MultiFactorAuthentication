import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: env.email.user,
    pass: env.email.pass,
  },
});

export const sendEmailVerification = async (to, token, customUrl) => {
  const verifyUrl = customUrl || `${env.clientUrl}/verify-email?token=${token}`;

  const mailOptions = {
    from: `"MFA Auth" <${env.email.user}>`,
    to,
    subject: "Verify your email",
    html: `
      <p>Thanks for registering or requesting a security change. Please verify this action by clicking the link below:</p>
      <p><a href="${verifyUrl}">Verify Email</a></p>
      <p>If you did not request this, you can ignore this email.</p>
    `,
  };

  await transporter.sendMail(mailOptions);
};

