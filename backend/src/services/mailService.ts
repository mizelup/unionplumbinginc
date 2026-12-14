import { transporter } from '../config/mail';
import { env } from '../config/env';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const from = `"${env.MAIL_FROM_NAME}" <${env.MAIL_FROM_EMAIL}>`;

export const mailService = {
  async sendPasswordReset(to: string, name: string, token: string) {
    const link = `${env.FRONTEND_URL}/reset-password?token=${token}`;
    await transporter.sendMail({
      from,
      to,
      subject: 'Recuperación de contraseña',
      html: `<p>Hola ${escapeHtml(name)},</p>
             <p>Recibimos una solicitud para restablecer tu contraseña. El enlace expira en 30 minutos:</p>
             <p><a href="${link}">Restablecer contraseña</a></p>
             <p>Si no fuiste tú, ignora este correo.</p>`,
    });
  },

  async sendInvite(to: string, name: string, token: string) {
    const link = `${env.FRONTEND_URL}/reset-password?token=${token}`;
    await transporter.sendMail({
      from,
      to,
      subject: 'Tu cuenta ha sido creada',
      html: `<p>Hola ${escapeHtml(name)},</p>
             <p>Se creó una cuenta para ti. Define tu contraseña aquí (el enlace expira en 48 horas):</p>
             <p><a href="${link}">Crear mi contraseña</a></p>`,
    });
  },
};