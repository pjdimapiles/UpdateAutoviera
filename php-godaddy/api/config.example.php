<?php
/**
 * GoDaddy Economy PHP Shared Hosting Configuration
 *
 * Copy this file to `api/config.php` before uploading to your `public_html/api/` folder.
 * Keep `config.php` out of public version control and never expose secrets to client JS.
 */

return [
    // PayPal REST API Credentials (from https://developer.paypal.com/dashboard/applications)
    // Required for automated PayPal Subscriptions (/v1/billing/subscriptions) and plan sync.
    'PAYPAL_CLIENT_ID' => '',
    'PAYPAL_CLIENT_SECRET' => '',
    'PAYPAL_ENV' => 'live', // 'live' for production billing, or 'sandbox' for testing
    'PAYPAL_WEBHOOK_ID' => '', // Optional: generated after adding webhook URL in PayPal Developer Dashboard

    // Marketplace Admin Owner Account
    // Set ADMIN_PASSCODE before uploading, OR leave empty to claim your password via first-run Admin Setup in the browser.
    'ADMIN_USERNAME' => 'PeteCetera99',
    'ADMIN_PASSCODE' => '',
    'ADMIN_EMAIL' => 'pj.dimapiles@gmail.com',

    // Outbound Email Sender Header (uses GoDaddy PHP mail() automatically if RESEND_API_KEY is empty)
    'EMAIL_FROM' => 'AutoGrid Global <noreply@yourdomain.com>',
    'RESEND_API_KEY' => '', // Optional: use Resend API instead of PHP mail()

    // Public Site Origin (e.g., https://yourdomain.com) for PayPal return_url & password reset links
    'APP_URL' => '',

    // Optional: Server-side Gemini API key if using the AI Customer Concierge on GoDaddy
    'GEMINI_API_KEY' => '',

    // Session signing secret (leave empty to auto-generate and store inside api/data/.secret.key)
    'SESSION_SECRET' => '',
];
