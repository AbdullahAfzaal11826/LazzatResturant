import crypto from 'crypto';

export type GatewayProvider = 'jazzcash' | 'easypaisa' | 'card' | 'bank_transfer';

export interface GatewayStatus {
  provider: GatewayProvider;
  label: string;
  configured: boolean;
  mode: 'live' | 'sandbox';
  notes: string;
}

export interface PaymentIntentPayload {
  provider: GatewayProvider;
  mode: 'live' | 'sandbox';
  providerRef: string;
  amount: number;
  currency: 'PKR';
  checkoutUrl?: string;
  formFields?: Record<string, string>;
  sandboxSignature?: string;
  instructions: string;
}

const SANDBOX_HMAC_KEY = crypto.randomBytes(32).toString('hex');

export function getGatewayStatuses(): GatewayStatus[] {
  const jcReady = Boolean(
    process.env.JAZZCASH_MERCHANT_ID &&
      process.env.JAZZCASH_PASSWORD &&
      process.env.JAZZCASH_INTEGRITY_SALT
  );
  const epReady = Boolean(
    process.env.EASYPAISA_STORE_ID && process.env.EASYPAISA_HASH_KEY
  );
  const pfReady = Boolean(
    process.env.PAYFAST_MERCHANT_ID && process.env.PAYFAST_SECURED_KEY
  );

  return [
    {
      provider: 'jazzcash',
      label: 'JazzCash Mobile / Voucher',
      configured: jcReady,
      mode: jcReady && process.env.JAZZCASH_ENV === 'live' ? 'live' : 'sandbox',
      notes: jcReady
        ? 'Merchant credentials detected on server.'
        : 'Running in Sandbox Test Mode. Add JAZZCASH_* variables to enable live merchant API.',
    },
    {
      provider: 'easypaisa',
      label: 'EasyPaisa Digital Wallet',
      configured: epReady,
      mode: epReady && process.env.EASYPAISA_ENV === 'live' ? 'live' : 'sandbox',
      notes: epReady
        ? 'Store credentials detected on server.'
        : 'Running in Sandbox Test Mode. Add EASYPAISA_* variables to enable live merchant API.',
    },
    {
      provider: 'card',
      label: 'Visa / Mastercard (PayFast PK)',
      configured: pfReady,
      mode: pfReady && process.env.PAYFAST_ENV === 'live' ? 'live' : 'sandbox',
      notes: pfReady
        ? 'PayFast merchant credentials detected on server.'
        : 'Running in Sandbox Test Mode. Add PAYFAST_* variables to process live cards.',
    },
    {
      provider: 'bank_transfer',
      label: 'Direct Bank Transfer (IBAN)',
      configured: true,
      mode: 'live',
      notes: 'Customer submits IBAN transfer reference; verified by restaurant accounts.',
    },
  ];
}

function computeJazzCashHash(fields: Record<string, string>, integritySalt: string): string {
  const sortedKeys = Object.keys(fields)
    .filter((k) => fields[k] !== undefined && fields[k] !== '')
    .sort();
  const hashString = integritySalt + '&' + sortedKeys.map((k) => fields[k]).join('&');
  return crypto.createHmac('sha256', integritySalt).update(hashString).digest('hex').toUpperCase();
}

export function computeSandboxSignature(providerRef: string, amount: number, provider: string): string {
  return crypto
    .createHmac('sha256', SANDBOX_HMAC_KEY)
    .update(`${provider}|${providerRef}|${amount}`)
    .digest('hex');
}

export function verifySandboxSignature(
  providerRef: string,
  amount: number,
  provider: string,
  signature: string
): boolean {
  const expected = computeSandboxSignature(providerRef, amount, provider);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(String(signature || ''), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createGatewayIntent(params: {
  provider: GatewayProvider;
  orderNumber: string;
  amount: number;
  customerPhone: string;
  customerEmail: string;
  callbackUrl: string;
}): PaymentIntentPayload {
  const { provider, orderNumber, amount, customerPhone, customerEmail, callbackUrl } = params;
  const providerRef = `LZT-${provider.toUpperCase().slice(0, 2)}-${Date.now()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  if (provider === 'jazzcash') {
    const merchantId = process.env.JAZZCASH_MERCHANT_ID?.trim();
    const password = process.env.JAZZCASH_PASSWORD?.trim();
    const salt = process.env.JAZZCASH_INTEGRITY_SALT?.trim();

    if (merchantId && password && salt) {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const txnDateTime = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(
        now.getHours()
      )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const expiryDate = new Date(now.getTime() + 60 * 60 * 1000);
      const txnExpiry = `${expiryDate.getFullYear()}${pad(expiryDate.getMonth() + 1)}${pad(
        expiryDate.getDate()
      )}${pad(expiryDate.getHours())}${pad(expiryDate.getMinutes())}${pad(expiryDate.getSeconds())}`;

      const fields: Record<string, string> = {
        pp_Version: '1.1',
        pp_TxnType: 'MWALLET',
        pp_Language: 'EN',
        pp_MerchantID: merchantId,
        pp_Password: password,
        pp_TxnRefNo: providerRef,
        pp_Amount: String(amount * 100),
        pp_TxnCurrency: 'PKR',
        pp_TxnDateTime: txnDateTime,
        pp_BillReference: orderNumber,
        pp_Description: `Lazat Restaurant Order ${orderNumber}`,
        pp_TxnExpiryDateTime: txnExpiry,
        pp_ReturnURL: callbackUrl,
        ppmpf_1: customerPhone,
      };
      fields.pp_SecureHash = computeJazzCashHash(fields, salt);
      const endpoint =
        process.env.JAZZCASH_ENV === 'live'
          ? 'https://payments.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/'
          : 'https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/';
      return {
        provider,
        mode: 'live',
        providerRef,
        amount,
        currency: 'PKR',
        checkoutUrl: endpoint,
        formFields: fields,
        instructions: 'Proceed to JazzCash hosted checkout to authorize payment.',
      };
    }

    return {
      provider,
      mode: 'sandbox',
      providerRef,
      amount,
      currency: 'PKR',
      sandboxSignature: computeSandboxSignature(providerRef, amount, provider),
      instructions:
        'SANDBOX TEST MODE: Live JazzCash merchant credentials are not configured. You may simulate a signed gateway callback below to test verification.',
    };
  }

  if (provider === 'easypaisa') {
    const storeId = process.env.EASYPAISA_STORE_ID?.trim();
    const hashKey = process.env.EASYPAISA_HASH_KEY?.trim();

    if (storeId && hashKey) {
      const payloadString = `amount=${amount}.00&orderRefNum=${providerRef}&postBackURL=${callbackUrl}&storeId=${storeId}`;
      const encryptedHash = crypto.createHmac('sha256', hashKey).update(payloadString).digest('hex');
      const endpoint =
        process.env.EASYPAISA_ENV === 'live'
          ? 'https://easypay.easypaisa.com.pk/easypay/Index.jsf'
          : 'https://easypaystg.easypaisa.com.pk/easypay/Index.jsf';
      return {
        provider,
        mode: 'live',
        providerRef,
        amount,
        currency: 'PKR',
        checkoutUrl: endpoint,
        formFields: {
          storeId,
          amount: `${amount}.00`,
          orderRefNum: providerRef,
          emailAddr: customerEmail || 'guest@lazat.pk',
          mobileNum: customerPhone,
          postBackURL: callbackUrl,
          merchantHashedReq: encryptedHash,
        },
        instructions: 'Proceed to EasyPaisa hosted checkout to authorize payment.',
      };
    }

    return {
      provider,
      mode: 'sandbox',
      providerRef,
      amount,
      currency: 'PKR',
      sandboxSignature: computeSandboxSignature(providerRef, amount, provider),
      instructions:
        'SANDBOX TEST MODE: Live EasyPaisa store credentials are not configured. You may simulate a signed gateway callback below to test verification.',
    };
  }

  if (provider === 'card') {
    const merchantId = process.env.PAYFAST_MERCHANT_ID?.trim();
    const securedKey = process.env.PAYFAST_SECURED_KEY?.trim();
    if (merchantId && securedKey) {
      const signature = crypto
        .createHmac('sha256', securedKey)
        .update(`${merchantId}|${providerRef}|${amount}|PKR`)
        .digest('hex');
      const endpoint =
        process.env.PAYFAST_ENV === 'live'
          ? 'https://ipg1.apps.net.pk/Ecommerce/api/Transaction/PostTransaction'
          : 'https://ipguat.apps.net.pk/Ecommerce/api/Transaction/PostTransaction';
      return {
        provider,
        mode: 'live',
        providerRef,
        amount,
        currency: 'PKR',
        checkoutUrl: endpoint,
        formFields: {
          MERCHANT_ID: merchantId,
          BASKET_ID: providerRef,
          TXNAMT: String(amount),
          CURRENCY_CODE: 'PKR',
          SUCCESS_URL: callbackUrl,
          FAILURE_URL: callbackUrl,
          CHECKOUT_URL: callbackUrl,
          SIGNATURE: signature,
        },
        instructions: 'Proceed to PayFast Visa/Mastercard hosted checkout.',
      };
    }

    return {
      provider,
      mode: 'sandbox',
      providerRef,
      amount,
      currency: 'PKR',
      sandboxSignature: computeSandboxSignature(providerRef, amount, provider),
      instructions:
        'SANDBOX TEST MODE: Live card gateway credentials are not configured. Card details are never collected on our servers.',
    };
  }

  return {
    provider: 'bank_transfer',
    mode: 'live',
    providerRef,
    amount,
    currency: 'PKR',
    instructions:
      'Transfer the exact PKR total to the restaurant IBAN shown and submit your bank transaction reference ID for verification.',
  };
}

export function verifyLiveGatewayCallback(
  provider: GatewayProvider,
  body: Record<string, string>
): { valid: boolean; providerRef: string; amountPkr: number; status: 'verified' | 'failed' } {
  if (provider === 'jazzcash') {
    const salt = process.env.JAZZCASH_INTEGRITY_SALT?.trim();
    if (!salt) return { valid: false, providerRef: '', amountPkr: 0, status: 'failed' };
    const receivedHash = String(body.pp_SecureHash || '').toUpperCase();
    const copy: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) {
      if (k !== 'pp_SecureHash' && k.startsWith('pp')) copy[k] = String(v);
    }
    const computed = computeJazzCashHash(copy, salt);
    const validHash =
      receivedHash.length === computed.length &&
      crypto.timingSafeEqual(Buffer.from(receivedHash), Buffer.from(computed));
    const isSuccess = body.pp_ResponseCode === '000';
    return {
      valid: validHash,
      providerRef: String(body.pp_TxnRefNo || ''),
      amountPkr: Math.round(Number(body.pp_Amount || 0) / 100),
      status: validHash && isSuccess ? 'verified' : 'failed',
    };
  }

  if (provider === 'easypaisa') {
    const hashKey = process.env.EASYPAISA_HASH_KEY?.trim();
    if (!hashKey) return { valid: false, providerRef: '', amountPkr: 0, status: 'failed' };
    const providerRef = String(body.orderRefNumber || body.orderRefNum || '');
    const amountPkr = Math.round(Number(body.amount || 0));
    const status = String(body.status || '').toUpperCase();
    const receivedHash = String(body.merchantHashedReq || '');
    const expected = crypto
      .createHmac('sha256', hashKey)
      .update(`${providerRef}|${amountPkr}|${status}`)
      .digest('hex');
    const valid =
      receivedHash.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(receivedHash), Buffer.from(expected));
    return {
      valid,
      providerRef,
      amountPkr,
      status: valid && status === '0000' ? 'verified' : 'failed',
    };
  }

  if (provider === 'card') {
    const securedKey = process.env.PAYFAST_SECURED_KEY?.trim();
    const merchantId = process.env.PAYFAST_MERCHANT_ID?.trim();
    if (!securedKey || !merchantId) return { valid: false, providerRef: '', amountPkr: 0, status: 'failed' };
    const providerRef = String(body.basket_id || body.BASKET_ID || '');
    const amountPkr = Math.round(Number(body.transaction_amount || body.TXNAMT || 0));
    const errCode = String(body.err_code || '');
    const receivedSig = String(body.validation_hash || '');
    const expected = crypto
      .createHmac('sha256', securedKey)
      .update(`${providerRef}|${securedKey}|${merchantId}|${errCode}`)
      .digest('hex');
    const valid =
      receivedSig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(receivedSig), Buffer.from(expected));
    return {
      valid,
      providerRef,
      amountPkr,
      status: valid && errCode === '000' ? 'verified' : 'failed',
    };
  }

  return { valid: false, providerRef: '', amountPkr: 0, status: 'failed' };
}
