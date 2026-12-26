import nodemailer from "nodemailer";
import { getSmtp } from "./settings.js";
export async function sendMail(subject, text, to) {
  const s = getSmtp();
  if (!(s.host && s.user && to)) throw new Error("SMTP non configuré");
  const t = nodemailer.createTransport({ host: s.host, port: s.port, secure: s.port === 465, auth: { user: s.user, pass: s.pass } });
  await t.sendMail({ from: s.from || s.user, to, subject, text });
}
