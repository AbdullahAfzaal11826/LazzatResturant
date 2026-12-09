import { getSupabaseAdmin } from './supabase.ts';

export interface MessagingProviderStatus {
  email: {
    configured: boolean;
    provider: string;
    sender: string;
    notes: string;
  };
  whatsapp: {
    configured: boolean;
    provider: string;
    notes: string;
  };
}

export function getMessagingProviderStatus(): MessagingProviderStatus {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.EMAIL_FROM?.trim();
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const waToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();

  return {
    email: {
      configured: Boolean(resendKey && emailFrom),
      provider: resendKey ? 'Resend Email API' : 'Not Connected',
      sender: emailFrom || '',
      notes:
        resendKey && emailFrom
          ? `Connected via Resend (${emailFrom})`
          : 'Configure RESEND_API_KEY and EMAIL_FROM in server Secrets to enable live promotional & transactional email delivery.',
    },
    whatsapp: {
      configured: Boolean(waPhoneId && waToken),
      provider: waPhoneId && waToken ? 'WhatsApp Business Cloud API' : 'Not Connected',
      notes:
        waPhoneId && waToken
          ? 'Connected via Meta WhatsApp Business Cloud API'
          : 'Configure WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN in server Secrets to enable live WhatsApp Business dispatch.',
    },
  };
}

async function logCommunication(entry: {
  campaign_id: number | null;
  customer_id: string | null;
  channel: 'email' | 'whatsapp';
  message_type: string;
  recipient: string;
  subject: string;
  body: string;
  status: 'sent' | 'skipped_no_consent' | 'provider_not_configured' | 'failed';
  error_detail: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase.from('communication_logs').insert(entry);
}

export async function dispatchChannelMessage(params: {
  campaignId?: number | null;
  customerId: string | null;
  channel: 'email' | 'whatsapp';
  messageType:
    | 'email_promotion'
    | 'whatsapp_promotion'
    | 'special_offer'
    | 'birthday'
    | 'reengagement'
    | 'order_notification'
    | 'reservation_confirmation';
  recipient: string;
  subject?: string;
  body: string;
}): Promise<{
  status: 'sent' | 'skipped_no_consent' | 'provider_not_configured' | 'failed';
  errorDetail: string;
}> {
  const supabase = getSupabaseAdmin();
  const isMarketing = [
    'email_promotion',
    'whatsapp_promotion',
    'special_offer',
    'birthday',
    'reengagement',
  ].includes(params.messageType);

  let finalBody = params.body;

  if (params.customerId) {
    const { data: prefs } = await supabase
      .from('communication_preferences')
      .select(
        'email_notifications, whatsapp_notifications, promotional_messages, unsubscribe_token, unsubscribed_at'
      )
      .eq('customer_id', params.customerId)
      .maybeSingle();

    if (prefs) {
      if (isMarketing) {
        const channelOk =
          params.channel === 'email'
            ? Boolean(prefs.email_notifications)
            : Boolean(prefs.whatsapp_notifications);
        if (!prefs.promotional_messages || prefs.unsubscribed_at || !channelOk) {
          await logCommunication({
            campaign_id: params.campaignId ?? null,
            customer_id: params.customerId,
            channel: params.channel,
            message_type: params.messageType,
            recipient: params.recipient,
            subject: params.subject || '',
            body: finalBody,
            status: 'skipped_no_consent',
            error_detail: 'Customer has not granted marketing consent or has unsubscribed.',
          });
          return {
            status: 'skipped_no_consent',
            errorDetail: 'Skipped: customer opted out or has no marketing consent.',
          };
        }
        const appUrl = process.env.APP_URL?.replace(/\/$/, '') || '';
        const unsubLink = appUrl
          ? `${appUrl}/api/unsubscribe?token=${prefs.unsubscribe_token}`
          : `/api/unsubscribe?token=${prefs.unsubscribe_token}`;
        finalBody = `${params.body}\n\nTo unsubscribe from Lazat Restaurant promotions: ${unsubLink}`;
      } else if (
        (params.channel === 'email' && !prefs.email_notifications) ||
        (params.channel === 'whatsapp' && !prefs.whatsapp_notifications)
      ) {
        await logCommunication({
          campaign_id: params.campaignId ?? null,
          customer_id: params.customerId,
          channel: params.channel,
          message_type: params.messageType,
          recipient: params.recipient,
          subject: params.subject || '',
          body: finalBody,
          status: 'skipped_no_consent',
          error_detail: 'Customer disabled this notification channel.',
        });
        return { status: 'skipped_no_consent', errorDetail: 'Notification preference disabled.' };
      }
    }
  }

  if (params.channel === 'email') {
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const emailFrom = process.env.EMAIL_FROM?.trim();
    if (!resendKey || !emailFrom || !params.recipient || !params.recipient.includes('@')) {
      const reason =
        !resendKey || !emailFrom
          ? 'Official Email provider (RESEND_API_KEY / EMAIL_FROM) is not configured.'
          : 'Customer has no valid email address.';
      const status = !resendKey || !emailFrom ? 'provider_not_configured' : 'failed';
      await logCommunication({
        campaign_id: params.campaignId ?? null,
        customer_id: params.customerId,
        channel: 'email',
        message_type: params.messageType,
        recipient: params.recipient || 'missing',
        subject: params.subject || '',
        body: finalBody,
        status,
        error_detail: reason,
      });
      return { status, errorDetail: reason };
    }

    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [params.recipient],
          subject: params.subject || 'Lazat Restaurant Update',
          text: finalBody,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        await logCommunication({
          campaign_id: params.campaignId ?? null,
          customer_id: params.customerId,
          channel: 'email',
          message_type: params.messageType,
          recipient: params.recipient,
          subject: params.subject || '',
          body: finalBody,
          status: 'failed',
          error_detail: errText.slice(0, 300),
        });
        return { status: 'failed', errorDetail: errText.slice(0, 200) };
      }
      await logCommunication({
        campaign_id: params.campaignId ?? null,
        customer_id: params.customerId,
        channel: 'email',
        message_type: params.messageType,
        recipient: params.recipient,
        subject: params.subject || '',
        body: finalBody,
        status: 'sent',
        error_detail: '',
      });
      return { status: 'sent', errorDetail: '' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Email network error';
      await logCommunication({
        campaign_id: params.campaignId ?? null,
        customer_id: params.customerId,
        channel: 'email',
        message_type: params.messageType,
        recipient: params.recipient,
        subject: params.subject || '',
        body: finalBody,
        status: 'failed',
        error_detail: msg.slice(0, 300),
      });
      return { status: 'failed', errorDetail: msg };
    }
  }

  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const waToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const cleanDigits = params.recipient.replace(/[^0-9]/g, '');
  const e164 = cleanDigits.startsWith('0') ? `92${cleanDigits.slice(1)}` : cleanDigits;

  if (!waPhoneId || !waToken || e164.length < 10) {
    const reason =
      !waPhoneId || !waToken
        ? 'Official WhatsApp Business API (WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN) is not configured.'
        : 'Customer phone number is invalid for WhatsApp.';
    const status = !waPhoneId || !waToken ? 'provider_not_configured' : 'failed';
    await logCommunication({
      campaign_id: params.campaignId ?? null,
      customer_id: params.customerId,
      channel: 'whatsapp',
      message_type: params.messageType,
      recipient: params.recipient || 'missing',
      subject: '',
      body: finalBody,
      status,
      error_detail: reason,
    });
    return { status, errorDetail: reason };
  }

  try {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${waPhoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${waToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: e164,
        type: 'text',
        text: { body: finalBody },
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      await logCommunication({
        campaign_id: params.campaignId ?? null,
        customer_id: params.customerId,
        channel: 'whatsapp',
        message_type: params.messageType,
        recipient: e164,
        subject: '',
        body: finalBody,
        status: 'failed',
        error_detail: errText.slice(0, 300),
      });
      return { status: 'failed', errorDetail: errText.slice(0, 200) };
    }
    await logCommunication({
      campaign_id: params.campaignId ?? null,
      customer_id: params.customerId,
      channel: 'whatsapp',
      message_type: params.messageType,
      recipient: e164,
      subject: '',
      body: finalBody,
      status: 'sent',
      error_detail: '',
    });
    return { status: 'sent', errorDetail: '' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'WhatsApp network error';
    await logCommunication({
      campaign_id: params.campaignId ?? null,
      customer_id: params.customerId,
      channel: 'whatsapp',
      message_type: params.messageType,
      recipient: e164,
      subject: '',
      body: finalBody,
      status: 'failed',
      error_detail: msg.slice(0, 300),
    });
    return { status: 'failed', errorDetail: msg };
  }
}
