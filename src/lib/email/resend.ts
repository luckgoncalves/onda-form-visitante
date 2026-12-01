import { Resend } from 'resend';

// Initialize Resend client only if API key is available
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

interface SendEmailParams {
  to: string;
  subject: string;
  body: string;
  fromName?: string;
}

// Template variables that can be used in email body
export interface EmailTemplateVariables {
  [key: string]: string;
}

/**
 * Replace template variables in email body
 * Variables are in format {{variableName}}
 */
export function replaceTemplateVariables(
  template: string,
  variables: EmailTemplateVariables
): string {
  let result = template;
  
  for (const [key, value] of Object.entries(variables)) {
    const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'gi');
    result = result.replace(regex, value);
  }
  
  return result;
}

/**
 * Send confirmation email to form respondent
 */
export async function sendFormConfirmationEmail({
  to,
  subject,
  body,
  fromName = 'Onda Dura',
}: SendEmailParams): Promise<{ success: boolean; error?: string }> {
  return sendEmail({ to, subject, html: formatEmailBody(body), fromName });
}

// O Resend aceita até 2 envios por segundo: os envios desta instância saem em fila, espaçados
const INTERVALO_ENVIO_MS = 550;
let filaEnvio: Promise<unknown> = Promise.resolve();

function naFila<T>(tarefa: () => Promise<T>): Promise<T> {
  const resultado = filaEnvio.then(tarefa);
  filaEnvio = resultado.catch(() => undefined).then(() => new Promise((r) => setTimeout(r, INTERVALO_ENVIO_MS)));
  return resultado;
}

/**
 * Envia um e-mail com HTML pronto (use layoutEmail para o cabeçalho e rodapé padrão)
 */
export async function sendEmail({
  to,
  subject,
  html,
  fromName = 'Onda Dura',
}: {
  to: string;
  subject: string;
  html: string;
  fromName?: string;
}): Promise<{ success: boolean; error?: string }> {
  // Skip if Resend is not configured
  if (!resend) {
    console.warn('Resend API key not configured. Skipping email send.');
    return { success: true }; // Return success to not block form submission
  }

  try {
    // Use your verified domain email. With onboarding@resend.dev you can only send to your own email.
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';
    if (!process.env.RESEND_FROM_EMAIL) {
      console.warn(
        'RESEND_FROM_EMAIL não definido. Defina no .env com um e-mail do seu domínio verificado (ex: noreply@seudominio.com) para enviar a qualquer destinatário.'
      );
    }

    const { data, error } = await naFila(() => resend.emails.send({
      from: `${fromName} <${fromEmail}>`,
      to: [to],
      subject: subject,
      html,
    }));

    if (error) {
      console.error('Resend error:', error);
      if (error.message?.includes('only send testing emails to your own')) {
        console.error(
          'Solução: adicione RESEND_FROM_EMAIL no .env com um e-mail do domínio verificado no Resend (ex: noreply@ondaduracuritiba.com.br) e reinicie o servidor.'
        );
      }
      return { success: false, error: error.message };
    }

    console.log('Email sent successfully:', data?.id);
    return { success: true };
  } catch (error) {
    console.error('Failed to send email:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erro ao enviar e-mail' 
    };
  }
}

/**
 * Format email body with basic HTML styling
 */
function formatEmailBody(body: string): string {
  // Convert line breaks to <br> tags
  const formattedBody = body.replace(/\n/g, '<br>');
  
  // Convert URLs to clickable links
  const urlRegex = /(https?:\/\/[^\s<]+)/g;
  const withLinks = formattedBody.replace(urlRegex, '<a href="$1" style="color: #06234f;">$1</a>');
  
  return layoutEmail(withLinks);
}

/**
 * Cabeçalho com o logo e rodapé padrão da Onda Dura em volta do conteúdo (HTML)
 */
export function layoutEmail(conteudo: string): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f4;">
        <table role="presentation" style="width: 100%; border-collapse: collapse;">
          <tr>
            <td align="center" style="padding: 40px 0;">
              <table role="presentation" style="width: 100%; max-width: 600px; border-collapse: collapse; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);">
                <!-- Header: faixa azul com o logo do app -->
                <tr>
                  <td style="padding: 28px 32px; text-align: center; background-color: #11187e; border-radius: 8px 8px 0 0;">
                    <img src="${process.env.NEXT_PUBLIC_APP_URL || 'https://app.ondaduracuritiba.com.br'}/email/logo-igreja-onda-branco.png" alt="igreja onda" width="192" height="40" style="display: inline-block; width: 192px; height: 40px; border: 0;">
                  </td>
                </tr>
                
                <!-- Content -->
                <tr>
                  <td style="padding: 32px; color: #333333; font-size: 16px; line-height: 1.6;">
                    ${conteudo}
                  </td>
                </tr>
                
                <!-- Footer -->
                <tr>
                  <td style="padding: 24px 32px; text-align: center; border-top: 1px solid #e5e5e5; color: #666666; font-size: 14px;">
                    <p style="margin: 0;">Este é um e-mail automático enviado pela Onda Dura.</p>
                    <p style="margin: 8px 0 0;">© ${new Date().getFullYear()} Onda Dura. Todos os direitos reservados.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}

/**
 * Normalize field label to variable key
 */
export function normalizeFieldLabelToVariable(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

/**
 * Get available template variables based on form fields
 */
export function getAvailableTemplateVariables(fields: { label: string }[]): Array<{ key: string; label: string; example: string }> {
  const variables: Array<{ key: string; label: string; example: string }> = [];
  
  // Add email variable
  variables.push({
    key: 'email',
    label: 'E-mail do respondente',
    example: 'usuario@email.com'
  });
  
  // Add variables from each field
  for (const field of fields) {
    const key = normalizeFieldLabelToVariable(field.label);
    variables.push({
      key,
      label: field.label,
      example: `Valor de "${field.label}"`
    });
  }
  
  return variables;
}

/**
 * Build template variables from form answers
 */
export function buildTemplateVariables(
  answers: { fieldLabel: string; value: string }[],
  respondentEmail?: string
): EmailTemplateVariables {
  const variables: EmailTemplateVariables = {};
  
  // Add respondent email
  if (respondentEmail) {
    variables['email'] = respondentEmail;
  }
  
  // Add each answer as a variable (using field label as key)
  for (const answer of answers) {
    const key = normalizeFieldLabelToVariable(answer.fieldLabel);
    variables[key] = answer.value;
  }
  
  return variables;
}
