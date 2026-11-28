<?php
declare(strict_types=1);

/**
 * AutoGrid Global — GoDaddy Economy PHP 8 Shared Hosting REST Backend
 *
 * Compatible with Apache + PHP 8.0+ (cURL, JSON, OpenSSL/Hash) — zero Composer or Node.js required.
 * Stores state safely in api/data/marketplace-db.json with exclusive file locking (flock).
 */

@ini_set('display_errors', '0');

$configPath = __DIR__ . '/config.php';
$APP_CONFIG = file_exists($configPath) ? (array) include $configPath : [];

function cfg(string $key, string $default = ''): string {
    global $APP_CONFIG;
    if (isset($APP_CONFIG[$key]) && is_string($APP_CONFIG[$key]) && trim($APP_CONFIG[$key]) !== '') {
        return trim($APP_CONFIG[$key]);
    }
    $env = getenv($key);
    return ($env !== false && trim((string) $env) !== '') ? trim((string) $env) : $default;
}

define('DATA_DIR', __DIR__ . '/data');
define('DB_PATH', DATA_DIR . '/marketplace-db.json');
define('SECRET_KEY_PATH', DATA_DIR . '/.secret.key');
define('MAX_IMAGES_PER_LISTING', 15);
define('DEFAULT_ADMIN_USERNAME', cfg('ADMIN_USERNAME', 'PeteCetera99'));
define('DEFAULT_ADMIN_EMAIL', cfg('ADMIN_EMAIL', 'pj.dimapiles@gmail.com'));

function ensureDataDir(): void {
    if (!is_dir(DATA_DIR)) {
        @mkdir(DATA_DIR, 0755, true);
    }
}

function getSessionSecret(): string {
    $configured = cfg('SESSION_SECRET', '');
    if ($configured !== '') {
        return $configured;
    }
    ensureDataDir();
    if (file_exists(SECRET_KEY_PATH)) {
        $stored = trim((string) @file_get_contents(SECRET_KEY_PATH));
        if (strlen($stored) >= 32) {
            return $stored;
        }
    }
    $generated = bin2hex(random_bytes(32));
    @file_put_contents(SECRET_KEY_PATH, $generated, LOCK_EX);
    @chmod(SECRET_KEY_PATH, 0600);
    return $generated;
}

function sendJson(int $statusCode, array $payload): never {
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function readJsonBody(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function getClientIp(): string {
    if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = explode(',', (string) $_SERVER['HTTP_X_FORWARDED_FOR']);
        return trim($parts[0]);
    }
    return (string) ($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1');
}

function resolvePublicAppOrigin(): string {
    $configured = cfg('APP_URL', '');
    if ($configured !== '' && $configured !== 'MY_APP_URL') {
        $parts = parse_url($configured);
        if (!empty($parts['scheme']) && !empty($parts['host']) && in_array($parts['scheme'], ['http', 'https'], true)) {
            $port = isset($parts['port']) ? ':' . $parts['port'] : '';
            return $parts['scheme'] . '://' . $parts['host'] . $port;
        }
    }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $scheme = $https ? 'https' : 'http';
    $host = (string) ($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? 'localhost');
    $host = preg_match('/^[a-zA-Z0-9.:-]+$/', $host) ? $host : 'localhost';
    return $scheme . '://' . $host;
}

function hmacHash(string $value): string {
    return hash_hmac('sha256', $value, getSessionSecret());
}

function base64UrlEncode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64UrlDecode(string $data): string|false {
    $pad = strlen($data) % 4;
    if ($pad > 0) {
        $data .= str_repeat('=', 4 - $pad);
    }
    return base64_decode(strtr($data, '-_', '+/'), true);
}

function signSessionToken(array $payload): string {
    $encoded = base64UrlEncode((string) json_encode($payload, JSON_UNESCAPED_SLASHES));
    $sig = base64UrlEncode(hash_hmac('sha256', $encoded, getSessionSecret(), true));
    return $encoded . '.' . $sig;
}

function verifySessionToken(string $token): ?array {
    $parts = explode('.', $token);
    if (count($parts) !== 2) {
        return null;
    }
    [$encoded, $sig] = $parts;
    $expected = base64UrlEncode(hash_hmac('sha256', $encoded, getSessionSecret(), true));
    if (!hash_equals($expected, $sig)) {
        return null;
    }
    $decodedRaw = base64UrlDecode($encoded);
    if ($decodedRaw === false) {
        return null;
    }
    $payload = json_decode($decodedRaw, true);
    if (!is_array($payload) || empty($payload['exp']) || (int) (microtime(true) * 1000) > (int) $payload['exp']) {
        return null;
    }
    return $payload;
}

function getAuthorizationHeader(): string {
    foreach (['HTTP_AUTHORIZATION', 'REDIRECT_HTTP_AUTHORIZATION'] as $key) {
        if (!empty($_SERVER[$key])) {
            return trim((string) $_SERVER[$key]);
        }
    }
    if (function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $k => $v) {
            if (strtolower((string) $k) === 'authorization') {
                return trim((string) $v);
            }
        }
    }
    return '';
}

function extractBearer(): ?array {
    $auth = getAuthorizationHeader();
    if (!str_starts_with($auth, 'Bearer ')) {
        return null;
    }
    return verifySessionToken(trim(substr($auth, 7)));
}

function requireAuth(): array {
    $session = extractBearer();
    if (!$session) {
        sendJson(401, ['error' => 'Authentication required.']);
    }
    return $session;
}

function requireAdmin(): array {
    $session = extractBearer();
    if (!$session) {
        sendJson(401, ['error' => 'Admin sign-in required.']);
    }
    if (($session['role'] ?? '') !== 'admin') {
        sendJson(403, ['error' => 'Admin privileges required.']);
    }
    return $session;
}

// RFC 6238 TOTP Helpers (Google Authenticator / Authy)
function generateBase32Secret(int $byteLen = 20): string {
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bytes = random_bytes($byteLen);
    $bits = 0;
    $value = 0;
    $out = '';
    for ($i = 0, $n = strlen($bytes); $i < $n; $i++) {
        $value = ($value << 8) | ord($bytes[$i]);
        $bits += 8;
        while ($bits >= 5) {
            $out .= $alphabet[($value >> ($bits - 5)) & 31];
            $bits -= 5;
        }
    }
    if ($bits > 0) {
        $out .= $alphabet[($value << (5 - $bits)) & 31];
    }
    return $out;
}

function decodeBase32(string $input): string {
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $clean = preg_replace('/[^A-Z2-7]/', '', strtoupper($input)) ?? '';
    $bits = 0;
    $value = 0;
    $out = '';
    for ($i = 0, $n = strlen($clean); $i < $n; $i++) {
        $idx = strpos($alphabet, $clean[$i]);
        if ($idx === false) {
            continue;
        }
        $value = ($value << 5) | $idx;
        $bits += 5;
        if ($bits >= 8) {
            $out .= chr(($value >> ($bits - 8)) & 0xff);
            $bits -= 8;
        }
    }
    return $out;
}

function computeTotpAtCounter(string $secretBase32, int $counter): string {
    $key = decodeBase32($secretBase32);
    $binCounter = pack('N*', 0, $counter);
    $hmac = hash_hmac('sha1', $binCounter, $key, true);
    $offset = ord($hmac[strlen($hmac) - 1]) & 0x0f;
    $code = (
        ((ord($hmac[$offset]) & 0x7f) << 24) |
        ((ord($hmac[$offset + 1]) & 0xff) << 16) |
        ((ord($hmac[$offset + 2]) & 0xff) << 8) |
        (ord($hmac[$offset + 3]) & 0xff)
    );
    return str_pad((string) ($code % 1000000), 6, '0', STR_PAD_LEFT);
}

function verifyTotp(string $secretBase32, string $submittedCode): bool {
    $clean = preg_replace('/\s+/', '', trim($submittedCode)) ?? '';
    if (!preg_match('/^\d{6}$/', $clean)) {
        return false;
    }
    $counter = (int) floor(time() / 30);
    for ($delta = -1; $delta <= 1; $delta++) {
        if (hash_equals(computeTotpAtCounter($secretBase32, $counter + $delta), $clean)) {
            return true;
        }
    }
    return false;
}

function defaultTiers(): array {
    return [
        [
            'id' => 'small',
            'name' => 'Small Lot',
            'tagline' => 'For independent traders & boutique micro-lots',
            'monthlyPriceUsd' => 49,
            'maxListings' => 15,
            'isPopular' => false,
            'paypalPlanId' => '',
            'features' => [
                ['id' => 'feat-listing-cap', 'label' => 'Up to 15 Active Car Listings', 'description' => 'Publish up to 15 live vehicle listings with multi-angle auto-carousel photos and 360° walkaround video.', 'enabled' => true],
                ['id' => 'feat-analytics', 'label' => 'Member Usage & View Analytics', 'description' => 'Track real-time listing views, buyer inquiry conversion, and inventory slot utilization.', 'enabled' => true],
                ['id' => 'feat-branding', 'label' => 'Custom Dealership Logo Branding', 'description' => 'Display your dealership or seller emblem across vehicle cards and listing detail pages.', 'enabled' => true],
                ['id' => 'feat-csv-manual', 'label' => 'Manual CSV Bulk Upload', 'description' => 'Import inventory spreadsheets with instant validation and downloadable error reports.', 'enabled' => true],
                ['id' => 'feat-email-workflows', 'label' => 'Automated Inquiry & Billing Emails', 'description' => 'Receive instant buyer lead notifications and automated PayPal monthly billing receipts.', 'enabled' => true],
                ['id' => 'feat-push-alerts', 'label' => 'Browser Push Status Alerts', 'description' => 'Stay notified on your computer or phone when trials end, renewals clear, or leads arrive.', 'enabled' => true],
                ['id' => 'feat-csv-autofeed', 'label' => 'Automated Website / DMS Feed Sync', 'description' => 'Connect a hosted CSV inventory URL for one-click automated dealer feed synchronization.', 'enabled' => false],
                ['id' => 'feat-priority-placement', 'label' => 'Priority Showroom Search Placement', 'description' => 'Boost inventory ranking in marketplace search results and verified dealer storefronts.', 'enabled' => false],
            ],
        ],
        [
            'id' => 'medium',
            'name' => 'Medium Lot',
            'tagline' => 'For growing dealerships & multi-brand showrooms',
            'monthlyPriceUsd' => 129,
            'maxListings' => 50,
            'isPopular' => true,
            'paypalPlanId' => '',
            'features' => [
                ['id' => 'feat-listing-cap', 'label' => 'Up to 50 Active Car Listings', 'description' => 'Publish up to 50 live vehicle listings with auto-carousel galleries, discount savings badges, and 360° video.', 'enabled' => true],
                ['id' => 'feat-analytics', 'label' => 'Member Usage & View Analytics', 'description' => 'Track real-time listing views, buyer inquiry conversion, and top-performing vehicle breakdowns.', 'enabled' => true],
                ['id' => 'feat-branding', 'label' => 'Custom Dealership Logo Branding', 'description' => 'Feature your verified showroom logo across every search result and dealer directory card.', 'enabled' => true],
                ['id' => 'feat-csv-manual', 'label' => 'Manual CSV Bulk Upload', 'description' => 'Import inventory spreadsheets with instant validation and automated error spreadsheets.', 'enabled' => true],
                ['id' => 'feat-email-workflows', 'label' => 'Automated Inquiry & Billing Emails', 'description' => 'Automated buyer lead routing, trial reminders, and monthly PayPal billing confirmations.', 'enabled' => true],
                ['id' => 'feat-push-alerts', 'label' => 'Browser Push Status Alerts', 'description' => 'Instant browser and mobile push notifications for subscription renewals and new leads.', 'enabled' => true],
                ['id' => 'feat-csv-autofeed', 'label' => 'Automated Website / DMS Feed Sync', 'description' => 'Connect your DMS or dealership website CSV feed URL for one-click inventory syncing.', 'enabled' => true],
                ['id' => 'feat-priority-placement', 'label' => 'Priority Showroom Search Placement', 'description' => 'Higher visibility across filtered search queries and regional dealership recommendations.', 'enabled' => true],
            ],
        ],
        [
            'id' => 'large',
            'name' => 'Large Lot',
            'tagline' => 'For high-volume rooftops & multi-location dealer groups',
            'monthlyPriceUsd' => 299,
            'maxListings' => null,
            'isPopular' => false,
            'paypalPlanId' => '',
            'features' => [
                ['id' => 'feat-listing-cap', 'label' => 'Unlimited Active Car Listings', 'description' => 'Publish unlimited vehicle inventory across multiple lots with full 360° walkaround video hosting.', 'enabled' => true],
                ['id' => 'feat-analytics', 'label' => 'Executive Fleet & Lead Analytics', 'description' => 'Full 30-day trend telemetry, top-performing stock tables, and buyer inquiry routing insights.', 'enabled' => true],
                ['id' => 'feat-branding', 'label' => 'Flagship Dealership Storefront & Logo', 'description' => 'Premier verified dealer directory placement with custom showroom logo and bio.', 'enabled' => true],
                ['id' => 'feat-csv-manual', 'label' => 'Manual CSV Bulk Upload', 'description' => 'High-volume spreadsheet ingestion with automatic model verification and error tracking.', 'enabled' => true],
                ['id' => 'feat-email-workflows', 'label' => 'Automated Inquiry & Billing Emails', 'description' => 'Priority automated lead alerts, monthly PayPal billing receipts, and account notifications.', 'enabled' => true],
                ['id' => 'feat-push-alerts', 'label' => 'Browser Push Status Alerts', 'description' => 'Real-time push alerts on desktop and mobile for subscription events and buyer inquiries.', 'enabled' => true],
                ['id' => 'feat-csv-autofeed', 'label' => 'Automated Website / DMS Feed Sync', 'description' => 'Direct automated website/DMS CSV feed synchronization with dual admin + seller reporting.', 'enabled' => true],
                ['id' => 'feat-priority-placement', 'label' => 'Top-Tier Featured Rotation', 'description' => 'Maximum search prominence and flagship showroom visibility across global buyer markets.', 'enabled' => true],
            ],
        ],
    ];
}

function defaultEmailWorkflows(): array {
    return [
        [
            'id' => 'wf-welcome',
            'key' => 'welcome_trial',
            'name' => 'Welcome & Trial Started',
            'triggerDescription' => 'Fires immediately when a new member signs up for Small, Medium, or Large Lot.',
            'subject' => 'Welcome to {{siteName}} — Your {{tierName}} Membership is Live',
            'bodyTemplate' => 'Hi {{fullName}}, your {{tierName}} account (@{{username}}) is ready. Start publishing vehicles or syncing your CSV feed from your Member Dashboard.',
            'enabled' => true,
            'sentCount' => 0,
            'lastTriggeredAt' => null,
        ],
        [
            'id' => 'wf-trial-ending',
            'key' => 'trial_ending',
            'name' => 'Free Trial Ending Reminder',
            'triggerDescription' => 'Reminds trialing members 3 days before their free trial converts to monthly PayPal billing.',
            'subject' => 'Reminder: Your {{siteName}} {{tierName}} Trial Ends Soon',
            'bodyTemplate' => 'Hi {{fullName}}, your free trial on {{tierName}} (${{priceUsd}}/mo) ends in {{daysRemaining}} day(s). Confirm your PayPal recurring billing to keep listings active.',
            'enabled' => true,
            'sentCount' => 0,
            'lastTriggeredAt' => null,
        ],
        [
            'id' => 'wf-receipt',
            'key' => 'monthly_receipt',
            'name' => 'PayPal Monthly Billing Receipt',
            'triggerDescription' => 'Sends a confirmation receipt whenever a PayPal monthly subscription or boost payment is verified.',
            'subject' => 'Payment Receipt — {{purposeLabel}} (${{amountUsd}} USD)',
            'bodyTemplate' => 'Thank you {{payerName}}! Your PayPal payment of ${{amountUsd}} USD (Ref: {{referenceCode}}) has been confirmed. Your {{tierName}} subscription is active.',
            'enabled' => true,
            'sentCount' => 0,
            'lastTriggeredAt' => null,
        ],
        [
            'id' => 'wf-tier-change',
            'key' => 'tier_upgraded',
            'name' => 'Tier Upgrade / Plan Change',
            'triggerDescription' => 'Confirms when a member upgrades or switches between Small, Medium, and Large tiers.',
            'subject' => 'Membership Updated to {{tierName}} on {{siteName}}',
            'bodyTemplate' => 'Hi {{fullName}}, your account has switched to {{tierName}} (${{priceUsd}}/mo). Your updated listing cap is now active.',
            'enabled' => true,
            'sentCount' => 0,
            'lastTriggeredAt' => null,
        ],
        [
            'id' => 'wf-new-lead',
            'key' => 'new_lead',
            'name' => 'Instant Buyer Inquiry Alert',
            'triggerDescription' => 'Routes new vehicle inquiries to the listing owner and admin notification email.',
            'subject' => 'New Buyer Inquiry for {{preferredVehicle}}',
            'bodyTemplate' => '{{customerName}} ({{customerEmail}}) inquired about {{preferredVehicle}}. Log in to your dashboard to reply promptly.',
            'enabled' => true,
            'sentCount' => 0,
            'lastTriggeredAt' => null,
        ],
        [
            'id' => 'wf-reset',
            'key' => 'password_reset',
            'name' => 'Password Reset Security Link',
            'triggerDescription' => 'Sends single-use 30-minute password recovery links when members request a reset.',
            'subject' => 'Reset Your {{siteName}} Password',
            'bodyTemplate' => 'Click the secure single-use reset link to set a new password for your account. This link expires in 30 minutes.',
            'enabled' => true,
            'sentCount' => 0,
            'lastTriggeredAt' => null,
        ],
    ];
}

function defaultMemberPreferences(): array {
    return [
        'pushSubscriptionAlerts' => true,
        'emailBillingReceipts' => true,
        'emailLeadAlerts' => true,
        'emailMarketingOptIn' => false,
        'loginAlertsEnabled' => true,
    ];
}

function isPayPalApiConfigured(): bool {
    return cfg('PAYPAL_CLIENT_ID', '') !== '' && cfg('PAYPAL_CLIENT_SECRET', '') !== '';
}

function defaultSeedVehicles(): array {
    $seedFile = __DIR__ . '/seed-vehicles.json';
    if (file_exists($seedFile)) {
        $decoded = json_decode((string) @file_get_contents($seedFile), true);
        if (is_array($decoded) && count($decoded) > 0) {
            return $decoded;
        }
    }
    return [
        [
            'id' => 'veh-1',
            'stockNumber' => 'AG-911GT3',
            'title' => '2024 Porsche 911 GT3 Touring',
            'make' => 'Porsche',
            'model' => '911',
            'trim' => 'GT3 Touring',
            'year' => 2024,
            'price' => 239000,
            'discountPrice' => 224500,
            'currency' => 'USD',
            'country' => 'United States',
            'city' => 'Austin, TX',
            'mileage' => 1450,
            'mileageUnit' => 'mi',
            'bodyType' => 'Coupe',
            'transmission' => 'Manual',
            'fuelType' => 'Petrol',
            'drivetrain' => 'RWD',
            'exteriorColor' => 'GT Silver Metallic',
            'runningCondition' => 'Runs & Drives · Concours',
            'condition' => 'Certified Pre-Owned',
            'sellerType' => 'Dealership',
            'sellerName' => 'Scot99 Performance Motors',
            'sellerContact' => 'scot99@autogrid.example',
            'description' => '6-speed manual GT3 Touring with carbon bucket seats, front axle lift, and Porsche ceramic composite brakes.',
            'highlights' => ['6-Speed Manual', 'Ceramic Brakes', 'Front Axle Lift'],
            'images' => ['/src/assets/images/porsche_gt3_front_1795720143595.jpg', '/src/assets/images/porsche_gt3_interior_1795720144287.jpg'],
            'video360Url' => 'turntable://veh-1',
            'video360Label' => '360° Studio Walkaround',
            'featured' => true,
            'isDemo' => true,
            'viewCount' => 42,
            'inquiryCount' => 3,
            'createdAt' => '2026-11-26',
        ],
        [
            'id' => 'veh-2',
            'stockNumber' => 'AG-LC300',
            'title' => '2024 Toyota Land Cruiser ZX Twin-Turbo',
            'make' => 'Toyota',
            'model' => 'Land Cruiser',
            'trim' => 'ZX V6',
            'year' => 2024,
            'price' => 108500,
            'discountPrice' => 99800,
            'currency' => 'USD',
            'country' => 'Japan',
            'city' => 'Tokyo',
            'mileage' => 4200,
            'mileageUnit' => 'km',
            'bodyType' => 'Truck SUV',
            'transmission' => 'Automatic',
            'fuelType' => 'Petrol',
            'drivetrain' => '4WD',
            'exteriorColor' => 'Precious White Pearl',
            'runningCondition' => 'Runs & Drives · Like New',
            'condition' => 'Used',
            'sellerType' => 'Dealership',
            'sellerName' => 'Tokyo Apex Motors',
            'sellerContact' => 'sales@autogrid.example',
            'description' => 'Flagship JDM ZX specification with rear-seat entertainment, triple differential locks, and complete export inspection.',
            'highlights' => ['Full-Time 4WD', 'Export Ready', 'Single Owner'],
            'images' => ['/src/assets/images/landcruiser_suv_exterior_1795720144081.jpg', '/src/assets/images/luxury_suv_interior_1795827541847.jpg'],
            'video360Url' => 'turntable://veh-2',
            'video360Label' => '360° Exterior Walkaround',
            'featured' => true,
            'isDemo' => true,
            'viewCount' => 31,
            'inquiryCount' => 2,
            'createdAt' => '2026-11-25',
        ],
    ];
}

function createInitialDb(): array {
    $nowIso = gmdate('c');
    $scotId = 'mem-scot99';
    return [
        'adminCredential' => null,
        'adminMfa' => ['enabled' => false, 'secret' => null, 'pendingSecret' => null],
        'feeConfig' => [
            'trialDays' => 15,
            'featuredBoostUsd' => 29,
            'adminNotificationEmail' => DEFAULT_ADMIN_EMAIL,
            'updatedAt' => gmdate('Y-m-d'),
        ],
        'tiers' => defaultTiers(),
        'paymentConfig' => [
            'paypalEnabled' => true,
            'paypalEmail' => DEFAULT_ADMIN_EMAIL,
            'paypalMeHandle' => '',
            'paypalMode' => strtolower(cfg('PAYPAL_ENV', 'live')) === 'sandbox' ? 'sandbox' : 'live',
            'paypalProductId' => '',
            'apiCredentialsConfigured' => isPayPalApiConfigured(),
            'updatedAt' => gmdate('Y-m-d'),
        ],
        'payments' => [],
        'securityConfig' => [
            'seoOnlyCrawlers' => true,
            'strictSiteGate' => false,
            'formAntiBotEnabled' => true,
            'aiConciergeEnabled' => true,
            'videoProxyEnabled' => true,
            'csvAutofeedEnabled' => true,
            'showDemoVehicles' => true,
            'updatedAt' => gmdate('Y-m-d'),
        ],
        'botAuditStats' => [
            'blockedScraperRequests' => 0,
            'blockedRateLimitRequests' => 0,
            'failedBotChallenges' => 0,
            'verifiedHumanSubmissions' => 0,
            'lastBlockedAgent' => null,
            'lastBlockedAt' => null,
        ],
        'vehicleTypes' => ['Pick-up', 'Truck SUV', 'Camper', 'SUV', 'Coupe', 'Sedan', 'Sports', 'Electric', 'Van', 'Convertible', 'Wagon'],
        'themeConfig' => null,
        'members' => [
            [
                'id' => $scotId,
                'username' => 'Scot99',
                'email' => 'scot99@autogrid.example',
                'fullName' => 'Scot Henderson',
                'phone' => '+1 (512) 555-0199',
                'bio' => 'Austin performance and international JDM/Euro inventory specialist.',
                'accountType' => 'Dealership',
                'companyName' => 'Scot99 Performance Motors',
                'country' => 'United States',
                'city' => 'Austin, TX',
                'logoUrl' => '',
                'feedUrl' => '',
                'autoSyncEnabled' => false,
                'lastFeedSyncAt' => null,
                'tier' => 'medium',
                'tierName' => 'Medium Lot',
                'plan' => 'monthly',
                'priceUsd' => 129,
                'maxListings' => 50,
                'status' => 'trialing',
                'trialStartedAt' => $nowIso,
                'trialEndsAt' => gmdate('c', time() + 15 * 86400),
                'nextBillingAt' => null,
                'paypalSubscriptionId' => null,
                'preferences' => defaultMemberPreferences(),
                'deviceFingerprintHash' => 'seeded-demo-device-scot99',
                'deviceTokenHash' => 'seeded-demo-token-scot99',
                'ipHash' => 'seeded-demo-ip',
                'passwordBcrypt' => '',
                'createdAt' => $nowIso,
            ],
        ],
        'trialDevices' => [],
        'passwordResetTokens' => [],
        'passwordResetDispatches' => [],
        'leads' => [],
        'vehicles' => defaultSeedVehicles(),
        'notificationLogs' => [],
        'memberNotifications' => [
            [
                'id' => 'mn-scot-welcome',
                'memberId' => $scotId,
                'type' => 'trial',
                'title' => 'Medium Lot Free Trial Active',
                'body' => 'Your 15-day Medium Lot membership trial (up to 50 active vehicles) is live. Activate monthly PayPal billing anytime from your Dashboard.',
                'read' => false,
                'createdAt' => $nowIso,
            ],
        ],
        'pushSubscriptions' => [],
        'emailWorkflows' => defaultEmailWorkflows(),
        'emailDispatchLogs' => [],
        'blogPosts' => [
            [
                'id' => 'blog-1',
                'title' => 'How 360° Walkaround Videos Build Buyer Trust Across Borders',
                'slug' => '360-walkaround-videos-buyer-trust',
                'excerpt' => 'Transparent 360° video walkarounds and structured inspection specs help buyers evaluate cross-border listings with confidence.',
                'content' => "Cross-border vehicle shopping used to rely on static, heavily cropped photos. Buyers want to see paint reflections, panel alignment, and cabin wear in motion.\n\nRequiring sellers to attach both a multi-angle photo gallery and a 360° walkaround video gives remote buyers showroom-grade confidence.",
                'coverImage' => '/src/assets/images/hero_showroom_coupe_1795720142971.jpg',
                'category' => 'Buyer Guides',
                'author' => DEFAULT_ADMIN_USERNAME,
                'published' => true,
                'readTimeMinutes' => 4,
                'createdAt' => gmdate('Y-m-d'),
                'updatedAt' => gmdate('Y-m-d'),
            ],
        ],
        'changelog' => [
            [
                'id' => 'chg-php-1',
                'version' => 'v2.0.0-php',
                'date' => gmdate('Y-m-d'),
                'title' => 'GoDaddy Economy PHP Edition, Small/Medium/Large Tiers & PayPal Recurring Billing',
                'category' => 'Architecture',
                'summary' => 'Complete zero-dependency PHP 8 REST API tailored for GoDaddy shared hosting with dynamic membership tiers, feature toggles, dashboard analytics, push alerts, and automated email workflows.',
                'items' => [
                    'Removed vehicle financing workflows cleanly for pure member listing marketplace',
                    'Dynamic Small ($49), Medium ($129), and Large ($299) membership tiers with per-tier feature toggles',
                    'PayPal REST Subscriptions & Checkout integration with automated monthly billing',
                    'File-locked JSON persistence + PHP mail() email workflows compatible with GoDaddy cPanel Economy',
                ],
            ],
        ],
        'roadmapNotes' => [],
        'usedChallenges' => [],
    ];
}

function readDb(): array {
    ensureDataDir();
    if (!file_exists(DB_PATH)) {
        $initial = createInitialDb();
        writeDb($initial);
        return $initial;
    }
    $fp = fopen(DB_PATH, 'rb');
    if (!$fp) {
        return createInitialDb();
    }
    flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);

    $parsed = json_decode((string) $raw, true);
    if (!is_array($parsed)) {
        return createInitialDb();
    }
    $defaults = createInitialDb();
    foreach ($defaults as $k => $v) {
        if (!array_key_exists($k, $parsed)) {
            $parsed[$k] = $v;
        }
    }
    $parsed['paymentConfig']['apiCredentialsConfigured'] = isPayPalApiConfigured();
    return $parsed;
}

function writeDb(array $db): void {
    ensureDataDir();
    $fp = fopen(DB_PATH, 'cb');
    if (!$fp) {
        sendJson(500, ['error' => 'Unable to open data store for writing on hosting server.']);
    }
    flock($fp, LOCK_EX);
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, (string) json_encode($db, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
}

function sanitizeMember(array $m): array {
    $now = time();
    $trialEndTs = !empty($m['trialEndsAt']) ? strtotime((string) $m['trialEndsAt']) : false;
    $daysRem = ($m['status'] ?? '') === 'trialing' && $trialEndTs !== false && $trialEndTs > $now
        ? max(1, (int) ceil(($trialEndTs - $now) / 86400))
        : 0;
    return [
        'id' => $m['id'],
        'username' => $m['username'],
        'email' => $m['email'],
        'fullName' => $m['fullName'],
        'phone' => $m['phone'] ?? '',
        'bio' => $m['bio'] ?? '',
        'accountType' => $m['accountType'] ?? 'Dealership',
        'companyName' => $m['companyName'] ?? '',
        'country' => $m['country'] ?? 'United States',
        'city' => $m['city'] ?? '',
        'logoUrl' => $m['logoUrl'] ?? '',
        'feedUrl' => $m['feedUrl'] ?? '',
        'autoSyncEnabled' => !empty($m['autoSyncEnabled']),
        'lastFeedSyncAt' => $m['lastFeedSyncAt'] ?? null,
        'tier' => $m['tier'] ?? 'medium',
        'tierName' => $m['tierName'] ?? 'Medium Lot',
        'plan' => 'monthly',
        'priceUsd' => (int) ($m['priceUsd'] ?? 129),
        'maxListings' => $m['maxListings'] ?? null,
        'status' => $m['status'] ?? 'trialing',
        'trialStartedAt' => $m['trialStartedAt'] ?? null,
        'trialEndsAt' => $m['trialEndsAt'] ?? null,
        'trialDaysRemaining' => $daysRem,
        'nextBillingAt' => $m['nextBillingAt'] ?? null,
        'paypalSubscriptionId' => $m['paypalSubscriptionId'] ?? null,
        'preferences' => array_merge(defaultMemberPreferences(), (array) ($m['preferences'] ?? [])),
        'createdAt' => $m['createdAt'] ?? gmdate('c'),
    ];
}

function pushMemberNotification(array &$db, string $memberId, string $type, string $title, string $body): array {
    $item = [
        'id' => 'mn-' . time() . '-' . bin2hex(random_bytes(2)),
        'memberId' => $memberId,
        'type' => $type,
        'title' => substr($title, 0, 120),
        'body' => substr($body, 0, 400),
        'read' => false,
        'createdAt' => gmdate('c'),
    ];
    array_unshift($db['memberNotifications'], $item);
    $db['memberNotifications'] = array_slice($db['memberNotifications'], 0, 300);
    return $item;
}

function sendOutboundEmail(string $toEmail, string $subject, string $htmlBody, string $plainText = ''): string {
    $resendKey = cfg('RESEND_API_KEY', '');
    $fromEmail = cfg('EMAIL_FROM', 'AutoGrid Global <noreply@' . ($_SERVER['HTTP_HOST'] ?? 'autogrid.local') . '>');

    if ($resendKey !== '' && function_exists('curl_init')) {
        $ch = curl_init('https://api.resend.com/emails');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . $resendKey,
                'Content-Type: application/json',
            ],
            CURLOPT_POSTFIELDS => json_encode([
                'from' => $fromEmail,
                'to' => [$toEmail],
                'subject' => $subject,
                'html' => $htmlBody,
            ]),
        ]);
        $resp = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($resp !== false && $code >= 200 && $code < 300) {
            return 'resend';
        }
    }

    // Native GoDaddy Shared Hosting PHP mail() delivery
    if (function_exists('mail')) {
        $headers = [
            'MIME-Version: 1.0',
            'Content-type: text/html; charset=UTF-8',
            'From: ' . $fromEmail,
        ];
        if (@mail($toEmail, $subject, $htmlBody, implode("\r\n", $headers))) {
            return 'php-mail';
        }
    }

    return 'preview-log';
}

function triggerAutomatedWorkflow(array &$db, string $key, string $toEmail, array $vars): ?array {
    $ruleIndex = null;
    foreach ($db['emailWorkflows'] as $idx => $rule) {
        if (($rule['key'] ?? '') === $key) {
            $ruleIndex = $idx;
            break;
        }
    }
    if ($ruleIndex === null || empty($db['emailWorkflows'][$ruleIndex]['enabled']) || $toEmail === '') {
        return null;
    }

    $rule = &$db['emailWorkflows'][$ruleIndex];
    $siteName = trim((string) ($db['themeConfig']['siteName'] ?? '')) ?: 'AutoGrid Global';
    $vars['siteName'] = $siteName;

    $replace = static function (string $tpl) use ($vars): string {
        return (string) preg_replace_callback('/\{\{(\w+)\}\}/', static function ($m) use ($vars) {
            $k = $m[1];
            return isset($vars[$k]) ? (string) $vars[$k] : '';
        }, $tpl);
    };

    $subject = $replace((string) $rule['subject']);
    $bodyText = $replace((string) $rule['bodyTemplate']);
    $html = '<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:20px;"><h2>'
        . htmlspecialchars($subject, ENT_QUOTES, 'UTF-8') . '</h2><p>'
        . htmlspecialchars($bodyText, ENT_QUOTES, 'UTF-8') . '</p></div>';

    $provider = sendOutboundEmail($toEmail, $subject, $html, $bodyText);
    $status = $provider === 'preview-log' ? 'logged' : 'sent';
    $nowIso = gmdate('c');
    $rule['sentCount'] = ((int) ($rule['sentCount'] ?? 0)) + 1;
    $rule['lastTriggeredAt'] = $nowIso;

    $log = [
        'id' => 'eml-' . time() . '-' . bin2hex(random_bytes(2)),
        'workflowKey' => $key,
        'toEmail' => $toEmail,
        'subject' => substr($subject, 0, 180),
        'bodyPreview' => substr($bodyText, 0, 260),
        'provider' => $provider,
        'status' => $status,
        'createdAt' => $nowIso,
    ];
    array_unshift($db['emailDispatchLogs'], $log);
    $db['emailDispatchLogs'] = array_slice($db['emailDispatchLogs'], 0, 150);
    return $log;
}

function memberTierHasFeature(array $db, ?array $member, string $featureId): bool {
    if (!$member) {
        return true;
    }
    $tierId = $member['tier'] ?? 'medium';
    foreach ($db['tiers'] as $t) {
        if (($t['id'] ?? '') === $tierId) {
            foreach ((array) ($t['features'] ?? []) as $f) {
                if (($f['id'] ?? '') === $featureId) {
                    return !empty($f['enabled']);
                }
            }
        }
    }
    return true;
}

function getPayPalBaseUrl(string $mode): string {
    return $mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}

function getPayPalAccessToken(string $mode): ?string {
    $clientId = cfg('PAYPAL_CLIENT_ID', '');
    $secret = cfg('PAYPAL_CLIENT_SECRET', '');
    if ($clientId === '' || $secret === '' || !function_exists('curl_init')) {
        return null;
    }
    $ch = curl_init(getPayPalBaseUrl($mode) . '/v1/oauth2/token');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_USERPWD => $clientId . ':' . $secret,
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        CURLOPT_POSTFIELDS => 'grant_type=client_credentials',
    ]);
    $raw = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($raw === false || $code < 200 || $code >= 300) {
        return null;
    }
    $json = json_decode($raw, true);
    return isset($json['access_token']) ? (string) $json['access_token'] : null;
}

function paypalApiRequest(string $mode, string $token, string $method, string $path, ?array $body = null): ?array {
    if (!function_exists('curl_init')) {
        return null;
    }
    $ch = curl_init(getPayPalBaseUrl($mode) . $path);
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $token,
            'Content-Type: application/json',
        ],
    ];
    if ($body !== null) {
        $opts[CURLOPT_POSTFIELDS] = json_encode($body, JSON_UNESCAPED_SLASHES);
    }
    curl_setopt_array($ch, $opts);
    $raw = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($raw === false || $code < 200 || $code >= 300) {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function ensurePayPalProductAndPlan(array &$db, array &$tier): ?string {
    $mode = ($db['paymentConfig']['paypalMode'] ?? 'sandbox') === 'live' ? 'live' : 'sandbox';
    $token = getPayPalAccessToken($mode);
    if (!$token) {
        return null;
    }
    $productId = (string) ($db['paymentConfig']['paypalProductId'] ?? '');
    if ($productId === '') {
        $siteName = trim((string) ($db['themeConfig']['siteName'] ?? '')) ?: 'AutoGrid Global';
        $prod = paypalApiRequest($mode, $token, 'POST', '/v1/catalogs/products', [
            'name' => $siteName . ' Dealer Membership',
            'description' => 'Recurring monthly automotive dealership listing subscription',
            'type' => 'SERVICE',
            'category' => 'SOFTWARE',
        ]);
        if (!empty($prod['id'])) {
            $productId = (string) $prod['id'];
            $db['paymentConfig']['paypalProductId'] = $productId;
        }
    }
    if ($productId === '') {
        return null;
    }
    $plan = paypalApiRequest($mode, $token, 'POST', '/v1/billing/plans', [
        'product_id' => $productId,
        'name' => $tier['name'] . ' Monthly Membership',
        'description' => substr((string) ($tier['tagline'] ?? ''), 0, 120),
        'status' => 'ACTIVE',
        'billing_cycles' => [
            [
                'frequency' => ['interval_unit' => 'MONTH', 'interval_count' => 1],
                'tenure_type' => 'REGULAR',
                'sequence' => 1,
                'total_cycles' => 0,
                'pricing_scheme' => [
                    'fixed_price' => [
                        'value' => number_format(max(1, (float) $tier['monthlyPriceUsd']), 2, '.', ''),
                        'currency_code' => 'USD',
                    ],
                ],
            ],
        ],
        'payment_preferences' => [
            'auto_bill_outstanding' => true,
            'payment_failure_threshold' => 2,
        ],
    ]);
    if (!empty($plan['id'])) {
        $tier['paypalPlanId'] = (string) $plan['id'];
        return (string) $plan['id'];
    }
    return null;
}

function buildHostedPayPalUrl(array $paymentConfig, float $amountUsd, string $label, string $refCode, bool $recurring): string {
    $host = ($paymentConfig['paypalMode'] ?? 'sandbox') === 'live'
        ? 'https://www.paypal.com/cgi-bin/webscr'
        : 'https://www.sandbox.paypal.com/cgi-bin/webscr';
    $business = trim((string) ($paymentConfig['paypalEmail'] ?? '')) ?: 'payments@autogrid.local';
    if ($recurring) {
        return $host . '?' . http_build_query([
            'cmd' => '_xclick-subscriptions',
            'business' => $business,
            'item_name' => $label . ' [' . $refCode . ']',
            'currency_code' => 'USD',
            'a3' => number_format($amountUsd, 2, '.', ''),
            'p3' => '1',
            't3' => 'M',
            'src' => '1',
            'sra' => '1',
            'no_note' => '1',
            'custom' => $refCode,
        ]);
    }
    $meHandle = preg_replace('/^@/', '', trim((string) ($paymentConfig['paypalMeHandle'] ?? ''))) ?? '';
    if ($meHandle !== '') {
        return 'https://www.paypal.com/paypalme/' . rawurlencode($meHandle) . '/' . number_format($amountUsd, 2, '.', '') . 'USD';
    }
    return $host . '?' . http_build_query([
        'cmd' => '_xclick',
        'business' => $business,
        'item_name' => $label . ' [' . $refCode . ']',
        'amount' => number_format($amountUsd, 2, '.', ''),
        'currency_code' => 'USD',
        'custom' => $refCode,
    ]);
}

function sanitizeHttpUrl(string $url): string {
    $trimmed = trim($url);
    $parts = parse_url($trimmed);
    if (!$parts || empty($parts['scheme']) || !in_array(strtolower($parts['scheme']), ['http', 'https'], true)) {
        return '';
    }
    return $trimmed;
}

function sanitizeSellerVideoUrl(string $rawUrl): array {
    $trimmed = trim($rawUrl);
    if ($trimmed === '') {
        return ['valid' => true, 'value' => ''];
    }
    if (str_starts_with($trimmed, 'turntable://')) {
        $slug = substr($trimmed, strlen('turntable://'));
        if (!preg_match('/^[a-zA-Z0-9._-]{1,100}$/', $slug)) {
            return ['valid' => false, 'value' => '', 'error' => 'Invalid 360° turntable reference.'];
        }
        return ['valid' => true, 'value' => $trimmed];
    }
    $safe = sanitizeHttpUrl($trimmed);
    if ($safe === '') {
        return ['valid' => false, 'value' => '', 'error' => 'Video URL must start with https:// or http://.'];
    }
    return ['valid' => true, 'value' => $safe];
}

// SSRF Protection for external URL fetch
function isPrivateOrBlockedIp(string $ip): bool {
    return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false;
}

function validateExternalFeedUrl(string $rawUrl): string {
    $parts = parse_url(trim($rawUrl));
    if (!$parts || empty($parts['scheme']) || empty($parts['host']) || !in_array(strtolower($parts['scheme']), ['http', 'https'], true)) {
        throw new RuntimeException('Only http:// or https:// feed URLs are allowed.');
    }
    $host = strtolower((string) $parts['host']);
    if ($host === 'localhost' || str_ends_with($host, '.local') || $host === 'metadata.google.internal') {
        throw new RuntimeException('Local or internal hostnames are not permitted.');
    }
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        if (isPrivateOrBlockedIp($host)) {
            throw new RuntimeException('Private IP addresses are not permitted.');
        }
        return trim($rawUrl);
    }
    $ips = @gethostbynamel($host);
    if (!is_array($ips) || count($ips) === 0) {
        throw new RuntimeException('Unable to resolve external feed hostname.');
    }
    foreach ($ips as $ip) {
        if (isPrivateOrBlockedIp($ip)) {
            throw new RuntimeException('Feed URL resolves to a restricted private network.');
        }
    }
    return trim($rawUrl);
}

function issueBotChallengePayload(): array {
    $a = random_int(2, 9);
    $b = random_int(1, 9);
    $challengeId = bin2hex(random_bytes(16));
    $expiresAt = ((int) (microtime(true) * 1000)) + 600000;
    $answer = (string) ($a + $b);
    return [
        'challengeId' => $challengeId,
        'prompt' => "Human Check: What is {$a} + {$b}?",
        'expiresAt' => $expiresAt,
        'signature' => hmacHash("botchk:{$challengeId}:{$answer}:{$expiresAt}"),
    ];
}

function verifyBotProofPayload(array &$db, mixed $proof): array {
    if (!is_array($proof)) {
        return ['ok' => false, 'reason' => 'Please complete the Anti-Bot human verification check.'];
    }
    if (!empty($proof['honeypot']) && trim((string) $proof['honeypot']) !== '') {
        return ['ok' => false, 'reason' => 'Automated bot submission rejected.'];
    }
    $challengeId = trim((string) ($proof['challengeId'] ?? ''));
    $answer = trim((string) ($proof['answer'] ?? ''));
    $signature = trim((string) ($proof['signature'] ?? ''));
    $expiresAt = (int) ($proof['expiresAt'] ?? 0);
    $startedAt = (int) ($proof['startedAt'] ?? 0);
    $nowMs = (int) (microtime(true) * 1000);

    if ($challengeId === '' || !preg_match('/^\d{1,3}$/', $answer) || $signature === '' || $expiresAt <= 0) {
        return ['ok' => false, 'reason' => 'Please enter the verification answer to prove you are human.'];
    }
    if ($nowMs > $expiresAt) {
        return ['ok' => false, 'reason' => 'Verification check expired. Click "New check" and try again.'];
    }
    if ($startedAt > 0 && ($nowMs - $startedAt) < 600) {
        return ['ok' => false, 'reason' => 'Submission happened too quickly. Please try again.'];
    }

    $used = (array) ($db['usedChallenges'] ?? []);
    foreach ($used as $cid => $exp) {
        if ($nowMs > (int) $exp) {
            unset($used[$cid]);
        }
    }
    if (isset($used[$challengeId])) {
        return ['ok' => false, 'reason' => 'Security check already used. Please refresh for a new check.'];
    }

    $expected = hmacHash("botchk:{$challengeId}:{$answer}:{$expiresAt}");
    if (!hash_equals($expected, $signature)) {
        return ['ok' => false, 'reason' => 'Incorrect Anti-Bot verification answer. Please try again.'];
    }

    $used[$challengeId] = $expiresAt;
    $db['usedChallenges'] = $used;
    return ['ok' => true];
}

function computeMemberAnalytics(array $db, array $member): array {
    $mine = array_values(array_filter($db['vehicles'], static fn($v) => ($v['ownerId'] ?? '') === $member['id']));
    $myIds = array_column($mine, 'id');
    $totalViews = array_sum(array_map(static fn($v) => (int) ($v['viewCount'] ?? 0), $mine));
    $memberLeads = array_values(array_filter($db['leads'], static fn($l) =>
        ($l['ownerId'] ?? '') === $member['id'] || (!empty($l['vehicleId']) && in_array($l['vehicleId'], $myIds, true))
    ));
    $totalInq = max(count($memberLeads), array_sum(array_map(static fn($v) => (int) ($v['inquiryCount'] ?? 0), $mine)));
    $featuredCount = count(array_filter($mine, static fn($v) => !empty($v['featured'])));
    $activeCount = count($mine);

    $dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    $dailySeries = [];
    for ($idx = 0; $idx < 7; $idx++) {
        $ts = time() - (6 - $idx) * 86400;
        $label = $dayNames[(int) date('w', $ts)];
        $dayStr = gmdate('Y-m-d', $ts);
        $dayInq = count(array_filter($memberLeads, static fn($l) => str_starts_with((string) ($l['createdAt'] ?? ''), $dayStr)));
        $baseViews = max(0, (int) round(($totalViews / 7) * (0.65 + ($idx % 3) * 0.25)));
        $dailySeries[] = [
            'label' => $label,
            'views' => $idx === 6 ? max($baseViews, $totalViews > 0 ? 1 : 0) : $baseViews,
            'inquiries' => $dayInq,
        ];
    }

    usort($mine, static fn($a, $b) => (int) ($b['viewCount'] ?? 0) <=> (int) ($a['viewCount'] ?? 0));
    $topListings = array_map(static fn($v) => [
        'id' => $v['id'],
        'title' => $v['title'],
        'stockNumber' => $v['stockNumber'] ?? null,
        'price' => (!empty($v['discountPrice']) && $v['discountPrice'] < $v['price']) ? $v['discountPrice'] : $v['price'],
        'views' => (int) ($v['viewCount'] ?? 0),
        'inquiries' => (int) ($v['inquiryCount'] ?? 0),
        'featured' => !empty($v['featured']),
    ], array_slice($mine, 0, 5));

    return [
        'activeListings' => $activeCount,
        'maxListings' => $member['maxListings'] ?? null,
        'totalViews' => $totalViews,
        'totalInquiries' => $totalInq,
        'featuredCount' => $featuredCount,
        'avgViewsPerListing' => $activeCount > 0 ? (int) round($totalViews / $activeCount) : 0,
        'dailySeries' => $dailySeries,
        'topListings' => $topListings,
    ];
}

function computeAdminAnalytics(array $db): array {
    $active = array_filter($db['members'], static fn($m) => ($m['status'] ?? '') === 'active');
    $trialing = array_filter($db['members'], static fn($m) => ($m['status'] ?? '') === 'trialing');
    $mrrUsd = array_sum(array_map(static fn($m) => (int) ($m['priceUsd'] ?? 0), $active));
    $totalViews = array_sum(array_map(static fn($v) => (int) ($v['viewCount'] ?? 0), $db['vehicles']));
    $paidPayments = array_filter($db['payments'], static fn($p) => ($p['status'] ?? '') === 'Paid');
    $totalRev = array_sum(array_map(static fn($p) => (float) ($p['amountUsd'] ?? 0), $paidPayments));

    $breakdown = [];
    foreach (['small', 'medium', 'large'] as $tid) {
        $breakdown[] = [
            'tierId' => $tid,
            'count' => count(array_filter($db['members'], static fn($m) => ($m['tier'] ?? 'medium') === $tid)),
        ];
    }

    return [
        'mrrUsd' => $mrrUsd,
        'activeMembers' => count($active),
        'trialingMembers' => count($trialing),
        'totalVehicles' => count($db['vehicles']),
        'totalViews' => $totalViews,
        'totalLeads' => count($db['leads']),
        'totalRevenueUsd' => $totalRev,
        'tierBreakdown' => $breakdown,
    ];
}

function processCsvFeedPhp(string $csvText, array $sellerInfo, string $adminEmail, string $source): array {
    $lines = preg_split("/\r\n|\n|\r/", trim($csvText));
    if (!is_array($lines) || count($lines) < 2) {
        throw new RuntimeException('CSV must contain a header row and at least one vehicle row.');
    }
    $headers = str_getcsv($lines[0]);
    $norm = array_map(static fn($h) => preg_replace('/[^a-z0-9]/', '', strtolower(trim((string) $h))), $headers);
    $findCol = static function (array $candidates) use ($norm): int {
        foreach ($candidates as $c) {
            $idx = array_search($c, $norm, true);
            if ($idx !== false) {
                return (int) $idx;
            }
        }
        return -1;
    };

    $iStock = $findCol(['stocknumber', 'stockno', 'stock', 'sku']);
    $iYear = $findCol(['year', 'yr', 'modelyear']);
    $iMake = $findCol(['make', 'brand', 'manufacturer']);
    $iModel = $findCol(['model', 'vehiclemodel']);
    $iTrim = $findCol(['trim', 'variant', 'edition', 'series']);
    $iColor = $findCol(['color', 'exteriorcolor', 'paint']);
    $iRunning = $findCol(['runningcondition', 'running', 'mechanicalcondition', 'conditionstatus']);
    $iPrice = $findCol(['price', 'listprice', 'msrp', 'usdprice']);
    $iDiscount = $findCol(['discountprice', 'saleprice', 'promoprice', 'discountedprice', 'specialprice']);
    $iDesc = $findCol(['description', 'desc', 'notes']);
    $iImages = $findCol(['images', 'imageurls', 'photos', 'image']);
    $iVideo = $findCol(['video360', 'video360url', 'walkaroundvideo', '360video']);
    $iMileage = $findCol(['mileage', 'odometer', 'km', 'miles']);
    $iBody = $findCol(['type', 'vehicletype', 'bodytype', 'body', 'category']);

    $imported = [];
    $errorRows = [];
    $discoveredTypes = [];

    for ($i = 1, $total = count($lines); $i < $total; $i++) {
        if (trim($lines[$i]) === '') {
            continue;
        }
        $row = str_getcsv($lines[$i]);
        $get = static fn(int $idx): string => ($idx >= 0 && $idx < count($row)) ? trim((string) $row[$idx]) : '';

        $stockRaw = $get($iStock);
        $yearRaw = $get($iYear);
        $makeRaw = $get($iMake);
        $modelRaw = $get($iModel);
        $trimRaw = $get($iTrim);
        $colorRaw = $get($iColor);
        $runningRaw = $get($iRunning);
        $priceRaw = $get($iPrice);
        $discountRaw = $get($iDiscount);

        $missing = [];
        if ($stockRaw === '') $missing[] = 'Stock Number';
        $yr = (int) $yearRaw;
        if ($yearRaw === '' || $yr < 1950 || $yr > 2027) $missing[] = 'Year';
        if ($makeRaw === '') $missing[] = 'Make';
        if ($modelRaw === '') $missing[] = 'Model';
        if ($trimRaw === '') $missing[] = 'Trim';
        if ($colorRaw === '') $missing[] = 'Color';
        if ($runningRaw === '') $missing[] = 'Running Condition';

        $numPrice = (float) preg_replace('/[^0-9.]/', '', $priceRaw);
        if ($priceRaw === '' || $numPrice <= 0) $missing[] = 'Price';
        $numDisc = $discountRaw !== '' ? (float) preg_replace('/[^0-9.]/', '', $discountRaw) : 0;
        $validDisc = ($numDisc > 0 && ($numPrice <= 0 || $numDisc < $numPrice)) ? (int) round($numDisc) : null;

        $listingId = 'veh-feed-' . time() . '-' . $i;
        $safeYear = $yr >= 1950 ? $yr : 2024;
        $safeMake = $makeRaw ?: 'Unspecified Make';
        $safeModel = $modelRaw ?: 'Unknown Model';
        $safePrice = $numPrice > 0 ? (int) round($numPrice) : 0;

        $rawImgs = array_values(array_filter(array_map('trim', preg_split('/[;|]/', $get($iImages)) ?: [])));
        $images = count($rawImgs) > 0 ? array_slice($rawImgs, 0, MAX_IMAGES_PER_LISTING) : ['/src/assets/images/porsche_gt3_front_1795720143595.jpg'];

        $vCheck = sanitizeSellerVideoUrl($get($iVideo));
        $videoUrl = (!empty($vCheck['valid']) && !empty($vCheck['value'])) ? $vCheck['value'] : 'turntable://' . $listingId;
        $bodyType = $get($iBody) ?: 'Coupe';
        if ($get($iBody) !== '' && !in_array(strtolower($bodyType), array_map('strtolower', $discoveredTypes), true)) {
            $discoveredTypes[] = $bodyType;
        }

        $rowErrors = count($missing) > 0 ? ['Missing: ' . implode(', ', $missing)] : [];
        $listing = [
            'id' => $listingId,
            'ownerId' => $sellerInfo['ownerId'],
            'stockNumber' => $stockRaw ?: 'AUTO-' . $i,
            'title' => trim($safeYear . ' ' . $safeMake . ' ' . $safeModel . ($trimRaw ? ' ' . $trimRaw : '')),
            'make' => $safeMake,
            'model' => $safeModel,
            'trim' => $trimRaw ?: null,
            'year' => $safeYear,
            'price' => $safePrice,
            'discountPrice' => $validDisc,
            'currency' => 'USD',
            'country' => $sellerInfo['country'] ?: 'United States',
            'city' => $sellerInfo['city'] ?: 'Austin, TX',
            'mileage' => (int) preg_replace('/[^0-9]/', '', $get($iMileage)),
            'mileageUnit' => 'mi',
            'bodyType' => $bodyType,
            'transmission' => 'Automatic',
            'fuelType' => $bodyType === 'Electric' ? 'Electric' : 'Petrol',
            'drivetrain' => 'AWD',
            'exteriorColor' => $colorRaw ?: 'Unspecified',
            'runningCondition' => $runningRaw ?: 'Pending Seller Verification',
            'condition' => 'Used',
            'sellerType' => $sellerInfo['sellerType'] ?: 'Dealership',
            'sellerName' => $sellerInfo['sellerName'],
            'sellerContact' => $sellerInfo['sellerContact'],
            'sellerLogo' => $sellerInfo['sellerLogo'] ?? '',
            'description' => $get($iDesc) ?: "{$safeYear} {$safeMake} {$safeModel} imported via dealer feed.",
            'highlights' => ['Stock #: ' . ($stockRaw ?: 'AUTO-' . $i), 'Running Condition: ' . ($runningRaw ?: 'Pending Review')],
            'images' => $images,
            'video360Url' => $videoUrl,
            'video360Label' => 'Seller 360° Walkaround Video',
            'featured' => false,
            'viewCount' => 0,
            'inquiryCount' => 0,
            'createdAt' => gmdate('Y-m-d'),
        ];
        if (count($rowErrors) > 0) {
            $listing['feedErrors'] = $rowErrors;
            $errorRows[] = [
                'rowNumber' => $i + 1,
                'stockNumber' => $stockRaw ?: '(missing)',
                'year' => $yearRaw ?: '(missing)',
                'make' => $makeRaw ?: '(missing)',
                'model' => $modelRaw ?: '(missing)',
                'trim' => $trimRaw ?: '(missing)',
                'color' => $colorRaw ?: '(missing)',
                'runningCondition' => $runningRaw ?: '(missing)',
                'price' => $priceRaw ?: '(missing)',
                'discountPrice' => $discountRaw ?: '—',
                'missingFields' => $missing,
                'modelUnknown' => false,
                'errorSummary' => implode(' | ', $rowErrors),
                'listingId' => $listingId,
                'listedOnline' => true,
            ];
        }
        $imported[] = $listing;
    }

    $notification = null;
    if (count($errorRows) > 0) {
        $notification = [
            'id' => 'notif-' . time(),
            'sellerEmail' => $sellerInfo['sellerEmail'],
            'adminEmail' => $adminEmail,
            'source' => $source,
            'totalImported' => count($imported),
            'errorCount' => count($errorRows),
            'errorRows' => $errorRows,
            'csvReportContent' => "Row #,Stock Number,Error Summary\n" . implode("\n", array_map(static fn($r) => "{$r['rowNumber']},{$r['stockNumber']},\"{$r['errorSummary']}\"", $errorRows)),
            'deliveryStatus' => "Error summary recorded for Seller ({$sellerInfo['sellerEmail']}) and Admin ({$adminEmail}).",
            'createdAt' => gmdate('c'),
        ];
    }

    return [
        'importedListings' => $imported,
        'errorRows' => $errorRows,
        'notification' => $notification,
        'discoveredTypes' => $discoveredTypes,
    ];
}

// =========================================================================
// ROUTE PARSING
// =========================================================================
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$uriPath = (string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$route = $uriPath;
if (str_starts_with($route, '/api/')) {
    $route = substr($route, 4); // keeps leading /
} elseif ($route === '/api') {
    $route = '/';
}

// Handle CORS preflight cleanly if hit directly
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// PUBLIC: Security & Anti-Bot
if ($method === 'GET' && $route === '/security/status') {
    $db = readDb();
    sendJson(200, [
        'seoOnlyCrawlers' => !empty($db['securityConfig']['seoOnlyCrawlers']),
        'strictSiteGate' => !empty($db['securityConfig']['strictSiteGate']),
        'formAntiBotEnabled' => !empty($db['securityConfig']['formAntiBotEnabled']),
        'aiConciergeEnabled' => !empty($db['securityConfig']['aiConciergeEnabled']),
        'videoProxyEnabled' => !empty($db['securityConfig']['videoProxyEnabled']),
        'csvAutofeedEnabled' => !empty($db['securityConfig']['csvAutofeedEnabled']),
        'showDemoVehicles' => ($db['securityConfig']['showDemoVehicles'] ?? true) !== false,
    ]);
}

if ($method === 'GET' && $route === '/security/bot-challenge') {
    sendJson(200, issueBotChallengePayload());
}

if ($method === 'POST' && $route === '/security/verify-human') {
    $body = readJsonBody();
    $db = readDb();
    $chk = verifyBotProofPayload($db, $body['botProof'] ?? null);
    if (!$chk['ok']) {
        $db['botAuditStats']['failedBotChallenges']++;
        writeDb($db);
        sendJson(400, ['error' => $chk['reason']]);
    }
    $db['botAuditStats']['verifiedHumanSubmissions']++;
    writeDb($db);
    $ip = getClientIp();
    $payload = base64UrlEncode((string) json_encode(['ipHash' => hmacHash('hpass:' . $ip), 'exp' => ((int) (microtime(true) * 1000)) + 1800000]));
    $sig = hmacHash('hpasssig:' . $payload);
    sendJson(200, ['verified' => true, 'humanPassToken' => $payload . '.' . $sig]);
}

// PUBLIC: Theme, Fees, Tiers, Payment Config, Types, Vehicles, Blog
if ($method === 'GET' && $route === '/theme') {
    $db = readDb();
    sendJson(200, ['theme' => $db['themeConfig']]);
}

if ($method === 'GET' && $route === '/fees') {
    $db = readDb();
    sendJson(200, ['fees' => $db['feeConfig']]);
}

if ($method === 'GET' && $route === '/tiers') {
    $db = readDb();
    sendJson(200, ['tiers' => $db['tiers']]);
}

if ($method === 'GET' && $route === '/payments/config') {
    $db = readDb();
    $cfgPay = $db['paymentConfig'];
    $cfgPay['apiCredentialsConfigured'] = isPayPalApiConfigured();
    sendJson(200, ['config' => $cfgPay]);
}

if ($method === 'GET' && $route === '/vehicle-types') {
    $db = readDb();
    sendJson(200, ['vehicleTypes' => $db['vehicleTypes']]);
}

if ($method === 'GET' && $route === '/vehicles') {
    $db = readDb();
    $memberLogos = [];
    foreach ($db['members'] as $m) {
        if (!empty($m['logoUrl'])) {
            $memberLogos[$m['id']] = $m['logoUrl'];
        }
    }
    $showDemo = ($db['securityConfig']['showDemoVehicles'] ?? true) !== false;
    $visible = [];
    $demoCount = 0;
    $realCount = 0;
    foreach ($db['vehicles'] as $v) {
        $isDemo = !empty($v['isDemo']);
        if ($isDemo) $demoCount++; else $realCount++;
        if (!$showDemo && $isDemo) continue;
        if (!empty($v['ownerId']) && isset($memberLogos[$v['ownerId']])) {
            $v['sellerLogo'] = $memberLogos[$v['ownerId']];
        }
        $visible[] = $v;
    }
    sendJson(200, ['vehicles' => $visible, 'demoVehiclesCount' => $demoCount, 'realVehiclesCount' => $realCount]);
}

if ($method === 'POST' && preg_match('#^/vehicles/([^/]+)/view$#', $route, $m)) {
    $id = urldecode($m[1]);
    $db = readDb();
    foreach ($db['vehicles'] as &$v) {
        if ($v['id'] === $id) {
            $v['viewCount'] = ((int) ($v['viewCount'] ?? 0)) + 1;
            writeDb($db);
            sendJson(200, ['ok' => true, 'viewCount' => $v['viewCount']]);
        }
    }
    sendJson(404, ['error' => 'Vehicle not found.']);
}

if ($method === 'GET' && $route === '/blog') {
    $db = readDb();
    $pub = array_values(array_filter($db['blogPosts'], static fn($p) => !empty($p['published'])));
    sendJson(200, ['posts' => $pub]);
}

if ($method === 'GET' && $route === '/sample-dealer-feed.csv') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="sample-dealer-feed.csv"');
    echo "Stock Number,Year,Make,Model,Trim,Color,Running Condition,Price,Discount Price,Description,Mileage,Type\n";
    echo "SCOT-911S,2024,Porsche,911,Carrera S,Chalk Gray,Runs & Drives · Mint,159000,141500,Clean Carfax 992 Carrera S.,4100,Coupe\n";
    echo "SCOT-LC300,2024,Toyota,Land Cruiser,ZX V6 Twin-Turbo,Pearl White,Runs & Drives · Like New,108000,97200,Full-option ZX trim.,6200,Truck SUV\n";
    exit;
}

// PAYPAL PAYMENTS: Create Recurring Subscription or Featured Boost Order
if ($method === 'POST' && ($route === '/payments/create-subscription' || $route === '/payments/create-checkout')) {
    $session = extractBearer();
    $body = readJsonBody();
    $purpose = (string) ($body['purpose'] ?? '');
    if (!in_array($purpose, ['tier_small', 'tier_medium', 'tier_large', 'featured_boost'], true)) {
        sendJson(400, ['error' => 'Valid PayPal payment purpose is required.']);
    }
    $db = readDb();
    $amountUsd = 0;
    $purposeLabel = '';
    $tierId = null;
    $billingCycle = 'monthly';
    $vehicleId = null;
    $vehicleTitle = null;
    $memberId = ($session && ($session['role'] ?? '') === 'member') ? $session['sub'] : null;

    if ($purpose === 'featured_boost') {
        if (!$session) {
            sendJson(401, ['error' => 'Sign in as a member or admin to boost a listing.']);
        }
        $vehicleId = trim((string) ($body['vehicleId'] ?? ''));
        if ($vehicleId === '') {
            sendJson(400, ['error' => 'vehicleId is required to boost a listing.']);
        }
        $veh = null;
        foreach ($db['vehicles'] as $v) {
            if ($v['id'] === $vehicleId) {
                $veh = $v;
                break;
            }
        }
        if (!$veh) {
            sendJson(404, ['error' => 'Vehicle listing not found.']);
        }
        if (($session['role'] ?? '') === 'member' && ($veh['ownerId'] ?? '') !== $session['sub']) {
            sendJson(403, ['error' => 'You can only boost your own vehicle listings.']);
        }
        $amountUsd = max(1, (int) ($db['feeConfig']['featuredBoostUsd'] ?? 29));
        $billingCycle = 'one-time';
        $vehicleTitle = $veh['title'];
        $purposeLabel = 'Featured Boost · ' . $veh['title'];
    } else {
        $tierId = str_replace('tier_', '', $purpose);
        $matchedTier = null;
        foreach ($db['tiers'] as $t) {
            if ($t['id'] === $tierId) {
                $matchedTier = $t;
                break;
            }
        }
        if (!$matchedTier) {
            sendJson(404, ['error' => 'Membership tier not found.']);
        }
        $amountUsd = max(1, (int) $matchedTier['monthlyPriceUsd']);
        $billingCycle = 'monthly';
        $purposeLabel = $matchedTier['name'] . ' Monthly Membership';
    }

    $cleanName = substr(trim((string) ($body['payerName'] ?? ($session['username'] ?? ''))), 0, 100);
    $cleanEmail = substr(trim((string) ($body['payerEmail'] ?? ($session['email'] ?? ''))), 0, 120);
    if ($cleanName === '' || !filter_var($cleanEmail, FILTER_VALIDATE_EMAIL)) {
        sendJson(400, ['error' => 'Valid payer name and email address are required.']);
    }

    $refCode = 'PP-' . strtoupper(bin2hex(random_bytes(3)));
    $finalUrl = buildHostedPayPalUrl($db['paymentConfig'], $amountUsd, $purposeLabel, $refCode, $billingCycle === 'monthly');
    $ppOrderId = null;
    $ppSubId = null;

    $mode = ($db['paymentConfig']['paypalMode'] ?? 'sandbox') === 'live' ? 'live' : 'sandbox';
    $ppToken = getPayPalAccessToken($mode);
    $origin = resolvePublicAppOrigin();

    if ($ppToken) {
        if ($billingCycle === 'monthly' && $tierId !== null) {
            $planId = null;
            foreach ($db['tiers'] as &$tRef) {
                if ($tRef['id'] === $tierId) {
                    $planId = !empty($tRef['paypalPlanId']) ? $tRef['paypalPlanId'] : ensurePayPalProductAndPlan($db, $tRef);
                    break;
                }
            }
            unset($tRef);
            if ($planId) {
                $sub = paypalApiRequest($mode, $ppToken, 'POST', '/v1/billing/subscriptions', [
                    'plan_id' => $planId,
                    'custom_id' => $refCode,
                    'subscriber' => [
                        'name' => ['given_name' => substr($cleanName, 0, 50)],
                        'email_address' => $cleanEmail,
                    ],
                    'application_context' => [
                        'return_url' => $origin . '/?ppReturn=' . rawurlencode($refCode),
                        'cancel_url' => $origin . '/?ppCancel=' . rawurlencode($refCode),
                        'user_action' => 'SUBSCRIBE_NOW',
                    ],
                ]);
                if ($sub) {
                    if (!empty($sub['id'])) $ppSubId = (string) $sub['id'];
                    foreach ((array) ($sub['links'] ?? []) as $lnk) {
                        if (($lnk['rel'] ?? '') === 'approve' && sanitizeHttpUrl((string) ($lnk['href'] ?? '')) !== '') {
                            $finalUrl = (string) $lnk['href'];
                        }
                    }
                }
            }
        } else {
            $ord = paypalApiRequest($mode, $ppToken, 'POST', '/v2/checkout/orders', [
                'intent' => 'CAPTURE',
                'purchase_units' => [[
                    'reference_id' => $refCode,
                    'description' => substr($purposeLabel, 0, 127),
                    'amount' => ['currency_code' => 'USD', 'value' => number_format($amountUsd, 2, '.', '')],
                ]],
                'application_context' => [
                    'return_url' => $origin . '/?ppReturn=' . rawurlencode($refCode),
                    'cancel_url' => $origin . '/?ppCancel=' . rawurlencode($refCode),
                ],
            ]);
            if ($ord) {
                if (!empty($ord['id'])) $ppOrderId = (string) $ord['id'];
                foreach ((array) ($ord['links'] ?? []) as $lnk) {
                    if (($lnk['rel'] ?? '') === 'approve' && sanitizeHttpUrl((string) ($lnk['href'] ?? '')) !== '') {
                        $finalUrl = (string) $lnk['href'];
                    }
                }
            }
        }
    }

    $nowIso = gmdate('c');
    $tx = [
        'id' => 'pay-' . time() . '-' . bin2hex(random_bytes(2)),
        'referenceCode' => $refCode,
        'purpose' => $purpose,
        'purposeLabel' => $purposeLabel,
        'tierId' => $tierId,
        'billingCycle' => $billingCycle,
        'amountUsd' => $amountUsd,
        'payerName' => $cleanName,
        'payerEmail' => $cleanEmail,
        'memberId' => $memberId,
        'vehicleId' => $vehicleId,
        'vehicleTitle' => $vehicleTitle,
        'gatewayUsed' => 'paypal',
        'paypalOrderId' => $ppOrderId,
        'paypalSubscriptionId' => $ppSubId,
        'checkoutUrl' => $finalUrl,
        'status' => 'Pending',
        'createdAt' => $nowIso,
        'updatedAt' => $nowIso,
    ];
    array_unshift($db['payments'], $tx);
    writeDb($db);

    $cfgPay = $db['paymentConfig'];
    $cfgPay['apiCredentialsConfigured'] = isPayPalApiConfigured();
    sendJson(201, ['payment' => $tx, 'config' => $cfgPay]);
}

if ($method === 'POST' && $route === '/payments/capture-or-verify') {
    $body = readJsonBody();
    $paymentId = (string) ($body['paymentId'] ?? '');
    $referenceCode = (string) ($body['referenceCode'] ?? '');
    $ppOrderId = (string) ($body['paypalOrderId'] ?? '');
    $ppSubId = (string) ($body['paypalSubscriptionId'] ?? '');
    $extNote = (string) ($body['externalTxNote'] ?? '');

    $db = readDb();
    $txIdx = null;
    foreach ($db['payments'] as $idx => $p) {
        if (($paymentId !== '' && $p['id'] === $paymentId) || ($referenceCode !== '' && $p['referenceCode'] === $referenceCode)) {
            $txIdx = $idx;
            break;
        }
    }
    if ($txIdx === null) {
        sendJson(404, ['error' => 'PayPal payment record not found.']);
    }
    $tx = &$db['payments'][$txIdx];
    if ($referenceCode !== '' && trim($referenceCode) !== $tx['referenceCode']) {
        sendJson(403, ['error' => 'Invalid payment reference code.']);
    }

    $mode = ($db['paymentConfig']['paypalMode'] ?? 'sandbox') === 'live' ? 'live' : 'sandbox';
    $ppToken = getPayPalAccessToken($mode);
    $verifiedPaid = false;

    $targetSubId = $ppSubId ?: ($tx['paypalSubscriptionId'] ?? '');
    $targetOrdId = $ppOrderId ?: ($tx['paypalOrderId'] ?? '');
    if ($ppToken && $targetSubId !== '') {
        $sub = paypalApiRequest($mode, $ppToken, 'GET', '/v1/billing/subscriptions/' . rawurlencode($targetSubId));
        if ($sub && in_array($sub['status'] ?? '', ['ACTIVE', 'APPROVED'], true)) {
            $verifiedPaid = true;
            $tx['paypalSubscriptionId'] = $targetSubId;
        }
    } elseif ($ppToken && $targetOrdId !== '') {
        $cap = paypalApiRequest($mode, $ppToken, 'POST', '/v2/checkout/orders/' . rawurlencode($targetOrdId) . '/capture', []);
        if ($cap && ($cap['status'] ?? '') === 'COMPLETED') {
            $verifiedPaid = true;
            $tx['paypalOrderId'] = $targetOrdId;
        }
    }

    if ($extNote !== '') {
        $tx['externalTxNote'] = substr(trim($extNote), 0, 240);
    }
    $tx['status'] = $verifiedPaid ? 'Paid' : 'Awaiting Confirmation';
    $tx['updatedAt'] = gmdate('c');

    $updatedMember = null;
    if ($verifiedPaid) {
        if (!empty($tx['memberId']) && !empty($tx['tierId'])) {
            $matchedTier = null;
            foreach ($db['tiers'] as $t) {
                if ($t['id'] === $tx['tierId']) {
                    $matchedTier = $t;
                    break;
                }
            }
            foreach ($db['members'] as &$mem) {
                if ($mem['id'] === $tx['memberId'] && $matchedTier) {
                    $mem['tier'] = $matchedTier['id'];
                    $mem['tierName'] = $matchedTier['name'];
                    $mem['priceUsd'] = (int) $matchedTier['monthlyPriceUsd'];
                    $mem['maxListings'] = $matchedTier['maxListings'] ?? null;
                    $mem['status'] = 'active';
                    $mem['nextBillingAt'] = gmdate('c', time() + 30 * 86400);
                    if (!empty($tx['paypalSubscriptionId'])) {
                        $mem['paypalSubscriptionId'] = $tx['paypalSubscriptionId'];
                    }
                    $updatedMember = sanitizeMember($mem);
                    pushMemberNotification(
                        $db,
                        $mem['id'],
                        'billing',
                        "{$matchedTier['name']} Subscription Active",
                        "Your PayPal monthly subscription (\${$matchedTier['monthlyPriceUsd']}/mo) has been verified and activated."
                    );
                    if (($mem['preferences']['emailBillingReceipts'] ?? true) !== false) {
                        triggerAutomatedWorkflow($db, 'monthly_receipt', $mem['email'], [
                            'payerName' => $tx['payerName'],
                            'amountUsd' => $tx['amountUsd'],
                            'purposeLabel' => $tx['purposeLabel'],
                            'referenceCode' => $tx['referenceCode'],
                            'tierName' => $matchedTier['name'],
                        ]);
                    }
                    break;
                }
            }
            unset($mem);
        } elseif (($tx['purpose'] ?? '') === 'featured_boost' && !empty($tx['vehicleId'])) {
            foreach ($db['vehicles'] as &$v) {
                if ($v['id'] === $tx['vehicleId']) {
                    $v['featured'] = true;
                    break;
                }
            }
            unset($v);
        }
    }

    writeDb($db);
    sendJson(200, ['payment' => $tx, 'activated' => $verifiedPaid, 'member' => $updatedMember]);
}

if ($method === 'POST' && preg_match('#^/payments/([^/]+)/confirm-reference$#', $route, $m)) {
    $id = urldecode($m[1]);
    $body = readJsonBody();
    $ref = trim((string) ($body['referenceCode'] ?? ''));
    $note = trim((string) ($body['externalTxNote'] ?? 'Member completed PayPal checkout confirmation'));
    $db = readDb();
    foreach ($db['payments'] as &$p) {
        if ($p['id'] === $id) {
            if ($ref === '' || $ref !== $p['referenceCode']) {
                sendJson(403, ['error' => 'Invalid payment reference code.']);
            }
            $p['externalTxNote'] = substr($note, 0, 240);
            if ($p['status'] === 'Pending') {
                $p['status'] = 'Awaiting Confirmation';
            }
            $p['updatedAt'] = gmdate('c');
            writeDb($db);
            sendJson(200, ['payment' => $p]);
        }
    }
    sendJson(404, ['error' => 'Payment record not found.']);
}

if ($method === 'POST' && $route === '/payments/paypal-webhook') {
    $webhookId = cfg('PAYPAL_WEBHOOK_ID', '');
    if ($webhookId === '') {
        sendJson(503, ['error' => 'PAYPAL_WEBHOOK_ID is not configured in api/config.php.']);
    }
    $db = readDb();
    $mode = ($db['paymentConfig']['paypalMode'] ?? 'live') === 'sandbox' ? 'sandbox' : 'live';
    $ppToken = getPayPalAccessToken($mode);
    if (!$ppToken) {
        sendJson(503, ['error' => 'PayPal API credentials are required to verify webhook signatures.']);
    }
    $eventBody = readJsonBody();
    $verify = paypalApiRequest($mode, $ppToken, 'POST', '/v1/notifications/verify-webhook-signature', [
        'transmission_id' => $_SERVER['HTTP_PAYPAL_TRANSMISSION_ID'] ?? '',
        'transmission_time' => $_SERVER['HTTP_PAYPAL_TRANSMISSION_TIME'] ?? '',
        'cert_url' => $_SERVER['HTTP_PAYPAL_CERT_URL'] ?? '',
        'auth_algo' => $_SERVER['HTTP_PAYPAL_AUTH_ALGO'] ?? '',
        'transmission_sig' => $_SERVER['HTTP_PAYPAL_TRANSMISSION_SIG'] ?? '',
        'webhook_id' => $webhookId,
        'webhook_event' => $eventBody,
    ]);
    if (!$verify || ($verify['verification_status'] ?? '') !== 'SUCCESS') {
        sendJson(401, ['error' => 'Invalid PayPal webhook signature.']);
    }
    $eventType = (string) ($eventBody['event_type'] ?? '');
    $resObj = (array) ($eventBody['resource'] ?? []);
    $subId = (string) ($resObj['billing_agreement_id'] ?? $resObj['id'] ?? '');
    if ($subId !== '') {
        foreach ($db['members'] as &$mem) {
            if (($mem['paypalSubscriptionId'] ?? '') === $subId) {
                if ($eventType === 'BILLING.SUBSCRIPTION.ACTIVATED' || $eventType === 'PAYMENT.SALE.COMPLETED') {
                    $mem['status'] = 'active';
                    $mem['nextBillingAt'] = gmdate('c', time() + 30 * 86400);
                    pushMemberNotification($db, $mem['id'], 'billing', 'Monthly Billing Confirmed', "Recurring PayPal billing succeeded for {$mem['tierName']}.");
                } elseif ($eventType === 'BILLING.SUBSCRIPTION.PAYMENT.FAILED') {
                    $mem['status'] = 'past_due';
                    pushMemberNotification($db, $mem['id'], 'billing', 'PayPal Renewal Payment Issue', 'Please check your PayPal funding method.');
                } elseif ($eventType === 'BILLING.SUBSCRIPTION.CANCELLED') {
                    $mem['status'] = 'cancelled';
                    $mem['nextBillingAt'] = null;
                    pushMemberNotification($db, $mem['id'], 'subscription', 'PayPal Subscription Cancelled', 'Your recurring billing agreement was cancelled.');
                }
                writeDb($db);
                break;
            }
        }
        unset($mem);
    }
    sendJson(200, ['received' => true]);
}

// AUTH ROUTES
if ($method === 'GET' && $route === '/auth/me') {
    $session = requireAuth();
    if (($session['role'] ?? '') === 'admin') {
        sendJson(200, ['role' => 'admin', 'username' => $session['username'], 'email' => $session['email']]);
    }
    $db = readDb();
    foreach ($db['members'] as $mem) {
        if ($mem['id'] === $session['sub']) {
            sendJson(200, ['role' => 'member', 'member' => sanitizeMember($mem)]);
        }
    }
    sendJson(401, ['error' => 'Member session is no longer valid.']);
}

if ($method === 'POST' && $route === '/auth/trial-eligibility') {
    $body = readJsonBody();
    $fp = trim((string) ($body['deviceFingerprint'] ?? ''));
    $tok = trim((string) ($body['deviceToken'] ?? ''));
    if ($fp === '') {
        sendJson(400, ['error' => 'Device fingerprint is required.']);
    }
    $fpHash = hmacHash('fp:' . $fp);
    $tokHash = $tok !== '' ? hmacHash('tok:' . $tok) : '';
    $db = readDb();
    $exists = false;
    foreach ($db['trialDevices'] as $d) {
        if ($d['deviceFingerprintHash'] === $fpHash || ($tokHash !== '' && $d['deviceTokenHash'] === $tokHash)) {
            $exists = true;
            break;
        }
    }
    $days = (int) ($db['feeConfig']['trialDays'] ?? 15);
    sendJson(200, [
        'eligibleForTrial' => !$exists,
        'reason' => $exists
            ? 'This computer or device has already claimed its one-time free trial.'
            : "Eligible for a {$days}-day free trial.",
    ]);
}

if ($method === 'POST' && $route === '/auth/signup') {
    $body = readJsonBody();
    $db = readDb();
    if (!empty($db['securityConfig']['formAntiBotEnabled'])) {
        $chk = verifyBotProofPayload($db, $body['botProof'] ?? null);
        if (!$chk['ok']) {
            $db['botAuditStats']['failedBotChallenges']++;
            writeDb($db);
            sendJson(400, ['error' => $chk['reason']]);
        }
        $db['botAuditStats']['verifiedHumanSubmissions']++;
    }

    $email = strtolower(trim((string) ($body['email'] ?? '')));
    $username = trim((string) ($body['username'] ?? explode('@', $email)[0]));
    $password = (string) ($body['password'] ?? '');
    $fullName = trim((string) ($body['fullName'] ?? ''));

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        sendJson(400, ['error' => 'Please enter a valid email address.']);
    }
    if (strlen($username) < 3) {
        sendJson(400, ['error' => 'Username must be at least 3 characters.']);
    }
    if (strlen($password) < 8) {
        sendJson(400, ['error' => 'Password must be at least 8 characters.']);
    }
    if ($fullName === '') {
        sendJson(400, ['error' => 'Full name is required.']);
    }

    $tierId = in_array($body['tierId'] ?? '', ['small', 'medium', 'large'], true) ? (string) $body['tierId'] : 'medium';
    $chosenTier = $db['tiers'][0];
    foreach ($db['tiers'] as $t) {
        if ($t['id'] === $tierId) {
            $chosenTier = $t;
            break;
        }
    }

    $fp = trim((string) ($body['deviceFingerprint'] ?? ''));
    $tok = trim((string) ($body['deviceToken'] ?? ''));
    if (strlen($fp) < 12) {
        sendJson(400, ['error' => 'Device verification signature is required.']);
    }
    foreach ($db['members'] as $m) {
        if (strtolower($m['email']) === $email || strtolower($m['username']) === strtolower($username)) {
            sendJson(409, ['error' => 'An account with this email or username already exists. Please log in.']);
        }
    }

    $fpHash = hmacHash('fp:' . $fp);
    $tokHash = $tok !== '' ? hmacHash('tok:' . $tok) : $fpHash;
    $ipHash = hmacHash('ip:' . getClientIp());
    $wantsTrial = ($body['useTrial'] ?? true) !== false;

    foreach ($db['trialDevices'] as &$d) {
        if ($wantsTrial && ($d['deviceFingerprintHash'] === $fpHash || $d['deviceTokenHash'] === $tokHash)) {
            $d['blockedAttempts'] = ((int) ($d['blockedAttempts'] ?? 0)) + 1;
            $d['lastBlockedEmail'] = $email;
            $d['lastBlockedAt'] = gmdate('c');
            writeDb($db);
            sendJson(409, [
                'code' => 'TRIAL_ALREADY_USED_ON_DEVICE',
                'error' => 'This computer or gadget has already used its one-time free trial. Uncheck the trial option to subscribe directly with PayPal, or log in.',
            ]);
        }
    }
    unset($d);

    $nowTs = time();
    $trialDays = (int) ($db['feeConfig']['trialDays'] ?? 15);
    $trialEndsIso = gmdate('c', $nowTs + $trialDays * 86400);
    $memberId = 'mem-' . bin2hex(random_bytes(4));

    $newMember = [
        'id' => $memberId,
        'username' => substr($username, 0, 40),
        'email' => $email,
        'fullName' => substr($fullName, 0, 100),
        'phone' => '',
        'bio' => '',
        'accountType' => ($body['accountType'] ?? '') === 'Dealership' ? 'Dealership' : 'Private Seller',
        'companyName' => substr(trim((string) ($body['companyName'] ?? '')), 0, 120),
        'country' => substr(trim((string) ($body['country'] ?? 'United States')), 0, 80),
        'city' => substr(trim((string) ($body['city'] ?? '')), 0, 80),
        'logoUrl' => '',
        'feedUrl' => '',
        'autoSyncEnabled' => false,
        'lastFeedSyncAt' => null,
        'tier' => $chosenTier['id'],
        'tierName' => $chosenTier['name'],
        'plan' => 'monthly',
        'priceUsd' => (int) $chosenTier['monthlyPriceUsd'],
        'maxListings' => $chosenTier['maxListings'] ?? null,
        'status' => $wantsTrial ? 'trialing' : 'active',
        'trialStartedAt' => $wantsTrial ? gmdate('c', $nowTs) : null,
        'trialEndsAt' => $wantsTrial ? $trialEndsIso : null,
        'nextBillingAt' => $wantsTrial ? $trialEndsIso : gmdate('c', $nowTs + 30 * 86400),
        'paypalSubscriptionId' => null,
        'preferences' => defaultMemberPreferences(),
        'deviceFingerprintHash' => $fpHash,
        'deviceTokenHash' => $tokHash,
        'ipHash' => $ipHash,
        'passwordBcrypt' => password_hash($password, PASSWORD_BCRYPT),
        'createdAt' => gmdate('c', $nowTs),
    ];

    $db['members'][] = $newMember;
    if ($wantsTrial) {
        $db['trialDevices'][] = [
            'deviceFingerprintHash' => $fpHash,
            'deviceTokenHash' => $tokHash,
            'ipHash' => $ipHash,
            'firstMemberId' => $memberId,
            'firstMemberEmail' => $email,
            'deviceSummary' => substr(trim((string) ($body['deviceSummary'] ?? 'Browser Device')), 0, 140),
            'claimedAt' => gmdate('c', $nowTs),
            'blockedAttempts' => 0,
        ];
    }

    pushMemberNotification(
        $db,
        $memberId,
        $wantsTrial ? 'trial' : 'subscription',
        'Welcome to ' . $chosenTier['name'],
        $wantsTrial
            ? "Your {$trialDays}-day free trial is live."
            : "Your {$chosenTier['name']} account (\${$chosenTier['monthlyPriceUsd']}/mo) is created."
    );
    triggerAutomatedWorkflow($db, 'welcome_trial', $email, [
        'fullName' => $newMember['fullName'],
        'username' => $newMember['username'],
        'tierName' => $chosenTier['name'],
        'priceUsd' => $chosenTier['monthlyPriceUsd'],
    ]);
    writeDb($db);

    $token = signSessionToken([
        'sub' => $memberId,
        'role' => 'member',
        'username' => $newMember['username'],
        'email' => $email,
        'exp' => ((int) (microtime(true) * 1000)) + 7 * 86400 * 1000,
    ]);
    sendJson(201, ['token' => $token, 'role' => 'member', 'member' => sanitizeMember($newMember)]);
}

if ($method === 'POST' && $route === '/auth/login') {
    $body = readJsonBody();
    $rawId = strtolower(trim((string) ($body['identifier'] ?? $body['email'] ?? '')));
    $password = (string) ($body['password'] ?? '');
    if ($rawId === '' || $password === '') {
        sendJson(400, ['error' => 'Username or email and password are required.']);
    }
    $db = readDb();
    foreach ($db['members'] as $mem) {
        if (strtolower($mem['email']) === $rawId || strtolower($mem['username']) === $rawId) {
            $storedBcrypt = (string) ($mem['passwordBcrypt'] ?? '');
            if ($storedBcrypt !== '' && password_verify($password, $storedBcrypt)) {
                $token = signSessionToken([
                    'sub' => $mem['id'],
                    'role' => 'member',
                    'username' => $mem['username'],
                    'email' => $mem['email'],
                    'exp' => ((int) (microtime(true) * 1000)) + 7 * 86400 * 1000,
                ]);
                sendJson(200, ['token' => $token, 'role' => 'member', 'member' => sanitizeMember($mem)]);
            }
        }
    }
    sendJson(401, ['error' => 'Invalid username/email or password.']);
}

if ($method === 'POST' && $route === '/auth/forgot-password') {
    $body = readJsonBody();
    $db = readDb();
    if (!empty($db['securityConfig']['formAntiBotEnabled'])) {
        $chk = verifyBotProofPayload($db, $body['botProof'] ?? null);
        if (!$chk['ok']) {
            $db['botAuditStats']['failedBotChallenges']++;
            writeDb($db);
            sendJson(400, ['error' => $chk['reason']]);
        }
        $db['botAuditStats']['verifiedHumanSubmissions']++;
    }
    $lookup = strtolower(trim((string) ($body['identifier'] ?? $body['email'] ?? '')));
    if ($lookup === '') {
        sendJson(400, ['error' => 'Please enter your member email address or username.']);
    }
    foreach ($db['members'] as $mem) {
        if (strtolower($mem['email']) === $lookup || strtolower($mem['username']) === $lookup) {
            $rawToken = bin2hex(random_bytes(32));
            $tokenHash = hmacHash('reset:' . $rawToken);
            $expiresAt = gmdate('c', time() + 1800);
            $tid = 'rst-' . bin2hex(random_bytes(4));
            $db['passwordResetTokens'][] = [
                'id' => $tid,
                'memberId' => $mem['id'],
                'tokenHash' => $tokenHash,
                'expiresAt' => $expiresAt,
                'usedAt' => null,
                'createdAt' => gmdate('c'),
            ];
            $resetUrl = resolvePublicAppOrigin() . '/?resetToken=' . rawurlencode($rawToken);
            $siteName = trim((string) ($db['themeConfig']['siteName'] ?? '')) ?: 'AutoGrid Global';
            $html = "<p>Hello @{$mem['username']},</p><p><a href=\"" . htmlspecialchars($resetUrl, ENT_QUOTES, 'UTF-8') . "\">Reset Password</a> (valid 30 minutes)</p>";
            $provider = sendOutboundEmail($mem['email'], "{$siteName} — Password Reset", $html);
            $channel = $provider === 'preview-log' ? 'admin-preview-outbox' : ($provider === 'resend' ? 'resend-email' : 'php-mail');
            array_unshift($db['passwordResetDispatches'], [
                'id' => $tid,
                'memberEmail' => $mem['email'],
                'memberUsername' => $mem['username'],
                'deliveryChannel' => $channel,
                'deliveryStatus' => $provider === 'preview-log' ? 'Logged to Admin Preview Outbox' : "Reset email sent via {$provider}",
                'expiresAt' => $expiresAt,
                'usedAt' => null,
                'previewResetUrl' => $channel === 'admin-preview-outbox' ? $resetUrl : null,
                'createdAt' => gmdate('c'),
            ]);
            $db['passwordResetDispatches'] = array_slice($db['passwordResetDispatches'], 0, 30);
            writeDb($db);
            break;
        }
    }
    sendJson(200, [
        'ok' => true,
        'deliveryMode' => 'email',
        'message' => 'If an account matches that email or username, a 30-minute password reset link has been processed.',
    ]);
}

if ($method === 'GET' && $route === '/auth/reset-password/verify') {
    $rawToken = trim((string) ($_GET['token'] ?? ''));
    if (strlen($rawToken) < 16) {
        sendJson(400, ['valid' => false, 'error' => 'Invalid or missing password reset token.']);
    }
    $db = readDb();
    $hash = hmacHash('reset:' . $rawToken);
    foreach ($db['passwordResetTokens'] as $t) {
        if ($t['tokenHash'] === $hash && empty($t['usedAt']) && strtotime((string) $t['expiresAt']) > time()) {
            foreach ($db['members'] as $m) {
                if ($m['id'] === $t['memberId']) {
                    sendJson(200, ['valid' => true, 'username' => $m['username'], 'maskedEmail' => '***@' . explode('@', $m['email'])[1]]);
                }
            }
        }
    }
    sendJson(400, ['valid' => false, 'error' => 'This password reset link is invalid or has expired.']);
}

if ($method === 'POST' && $route === '/auth/reset-password') {
    $body = readJsonBody();
    $rawToken = trim((string) ($body['token'] ?? ''));
    $newPw = (string) ($body['newPassword'] ?? '');
    if (strlen($rawToken) < 16 || strlen($newPw) < 8) {
        sendJson(400, ['error' => 'Valid reset token and 8+ character password are required.']);
    }
    $db = readDb();
    $hash = hmacHash('reset:' . $rawToken);
    foreach ($db['passwordResetTokens'] as &$t) {
        if ($t['tokenHash'] === $hash && empty($t['usedAt']) && strtotime((string) $t['expiresAt']) > time()) {
            foreach ($db['members'] as &$m) {
                if ($m['id'] === $t['memberId']) {
                    $m['passwordBcrypt'] = password_hash($newPw, PASSWORD_BCRYPT);
                    $t['usedAt'] = gmdate('c');
                    writeDb($db);
                    sendJson(200, ['ok' => true, 'username' => $m['username'], 'message' => "Password updated for @{$m['username']}."]);
                }
            }
        }
    }
    sendJson(400, ['error' => 'This password reset link is invalid or has expired.']);
}

// MEMBER DASHBOARD, PROFILE, SECURITY, SUBSCRIPTIONS, NOTIFICATIONS & PUSH
if ($method === 'GET' && $route === '/member/dashboard') {
    $session = requireAuth();
    if (($session['role'] ?? '') !== 'member') sendJson(403, ['error' => 'Member account required.']);
    $db = readDb();
    foreach ($db['members'] as $m) {
        if ($m['id'] === $session['sub']) {
            $unread = count(array_filter($db['memberNotifications'], static fn($n) => $n['memberId'] === $m['id'] && empty($n['read'])));
            sendJson(200, ['member' => sanitizeMember($m), 'analytics' => computeMemberAnalytics($db, $m), 'unreadNotifications' => $unread]);
        }
    }
    sendJson(404, ['error' => 'Member not found.']);
}

if ($method === 'PUT' && $route === '/member/profile') {
    $session = requireAuth();
    if (($session['role'] ?? '') !== 'member') sendJson(403, ['error' => 'Member account required.']);
    $body = readJsonBody();
    $db = readDb();
    foreach ($db['members'] as &$m) {
        if ($m['id'] === $session['sub']) {
            if (!empty($body['email'])) {
                $nextEmail = strtolower(trim((string) $body['email']));
                if (!filter_var($nextEmail, FILTER_VALIDATE_EMAIL)) sendJson(400, ['error' => 'Valid email address required.']);
                foreach ($db['members'] as $other) {
                    if ($other['id'] !== $m['id'] && strtolower($other['email']) === $nextEmail) {
                        sendJson(409, ['error' => 'Another member already uses that email.']);
                    }
                }
                $m['email'] = $nextEmail;
            }
            if (!empty($body['fullName'])) $m['fullName'] = substr(trim((string) $body['fullName']), 0, 100);
            if (isset($body['phone'])) $m['phone'] = substr(trim((string) $body['phone']), 0, 40);
            if (isset($body['bio'])) $m['bio'] = substr(trim((string) $body['bio']), 0, 500);
            if (in_array($body['accountType'] ?? '', ['Dealership', 'Private Seller'], true)) $m['accountType'] = $body['accountType'];
            if (isset($body['companyName'])) $m['companyName'] = substr(trim((string) $body['companyName']), 0, 120);
            if (!empty($body['country'])) $m['country'] = substr(trim((string) $body['country']), 0, 80);
            if (isset($body['city'])) $m['city'] = substr(trim((string) $body['city']), 0, 80);
            if (isset($body['logoUrl'])) {
                $logo = trim((string) $body['logoUrl']);
                if ($logo === '' || str_starts_with($logo, 'data:image/') || sanitizeHttpUrl($logo) !== '') {
                    $m['logoUrl'] = substr($logo, 0, 1500000);
                }
            }
            if (isset($body['feedUrl'])) $m['feedUrl'] = substr(trim((string) $body['feedUrl']), 0, 500);
            if (isset($body['autoSyncEnabled'])) $m['autoSyncEnabled'] = (bool) $body['autoSyncEnabled'];

            foreach ($db['vehicles'] as &$v) {
                if (($v['ownerId'] ?? '') === $m['id']) {
                    $v['sellerLogo'] = $m['logoUrl'];
                    $v['sellerName'] = $m['companyName'] ?: ($m['fullName'] ?: $m['username']);
                }
            }
            unset($v);
            writeDb($db);
            sendJson(200, ['member' => sanitizeMember($m)]);
        }
    }
    sendJson(404, ['error' => 'Member not found.']);
}

if ($method === 'PUT' && $route === '/member/security/password') {
    $session = requireAuth();
    if (($session['role'] ?? '') !== 'member') sendJson(403, ['error' => 'Member account required.']);
    $body = readJsonBody();
    $cur = (string) ($body['currentPassword'] ?? '');
    $next = (string) ($body['newPassword'] ?? '');
    if ($cur === '' || strlen($next) < 8) {
        sendJson(400, ['error' => 'Current password and an 8+ character new password are required.']);
    }
    $db = readDb();
    foreach ($db['members'] as &$m) {
        if ($m['id'] === $session['sub']) {
            if (empty($m['passwordBcrypt']) || !password_verify($cur, (string) $m['passwordBcrypt'])) {
                sendJson(401, ['error' => 'Current password is incorrect.']);
            }
            $m['passwordBcrypt'] = password_hash($next, PASSWORD_BCRYPT);
            pushMemberNotification($db, $m['id'], 'system', 'Account Password Updated', 'Your member password was updated from Profile & Security Settings.');
            writeDb($db);
            sendJson(200, ['ok' => true, 'message' => 'Password updated successfully.']);
        }
    }
    sendJson(404, ['error' => 'Member not found.']);
}

if ($method === 'PUT' && $route === '/member/preferences') {
    $session = requireAuth();
    if (($session['role'] ?? '') !== 'member') sendJson(403, ['error' => 'Member account required.']);
    $body = readJsonBody();
    $db = readDb();
    foreach ($db['members'] as &$m) {
        if ($m['id'] === $session['sub']) {
            $m['preferences'] = array_merge(defaultMemberPreferences(), (array) ($m['preferences'] ?? []), (array) ($body['preferences'] ?? []));
            writeDb($db);
            sendJson(200, ['member' => sanitizeMember($m)]);
        }
    }
    sendJson(404, ['error' => 'Member not found.']);
}

if ($method === 'POST' && $route === '/member/subscription/change-tier') {
    $session = requireAuth();
    if (($session['role'] ?? '') !== 'member') sendJson(403, ['error' => 'Member account required.']);
    $body = readJsonBody();
    $tierId = (string) ($body['tierId'] ?? '');
    $db = readDb();
    $tier = null;
    foreach ($db['tiers'] as $t) {
        if ($t['id'] === $tierId) { $tier = $t; break; }
    }
    if (!$tier) sendJson(404, ['error' => 'Selected membership tier not found.']);
    foreach ($db['members'] as &$m) {
        if ($m['id'] === $session['sub']) {
            $m['tier'] = $tier['id'];
            $m['tierName'] = $tier['name'];
            $m['priceUsd'] = (int) $tier['monthlyPriceUsd'];
            $m['maxListings'] = $tier['maxListings'] ?? null;
            pushMemberNotification($db, $m['id'], 'subscription', "Plan Switched to {$tier['name']}", "Your tier is now {$tier['name']} (\${$tier['monthlyPriceUsd']}/mo).");
            triggerAutomatedWorkflow($db, 'tier_upgraded', $m['email'], ['fullName' => $m['fullName'], 'tierName' => $tier['name'], 'priceUsd' => $tier['monthlyPriceUsd']]);
            writeDb($db);
            sendJson(200, ['member' => sanitizeMember($m), 'tier' => $tier]);
        }
    }
    sendJson(404, ['error' => 'Member not found.']);
}

if ($method === 'POST' && $route === '/member/subscription/cancel') {
    $session = requireAuth();
    if (($session['role'] ?? '') !== 'member') sendJson(403, ['error' => 'Member account required.']);
    $db = readDb();
    foreach ($db['members'] as &$m) {
        if ($m['id'] === $session['sub']) {
            if (!empty($m['paypalSubscriptionId']) && isPayPalApiConfigured()) {
                $mode = ($db['paymentConfig']['paypalMode'] ?? 'sandbox') === 'live' ? 'live' : 'sandbox';
                $tok = getPayPalAccessToken($mode);
                if ($tok) {
                    paypalApiRequest($mode, $tok, 'POST', '/v1/billing/subscriptions/' . rawurlencode((string) $m['paypalSubscriptionId']) . '/cancel', ['reason' => 'Member requested cancellation']);
                }
            }
            $m['status'] = 'cancelled';
            $m['nextBillingAt'] = null;
            pushMemberNotification($db, $m['id'], 'subscription', 'Auto-Renewal Cancelled', 'Your recurring PayPal billing cycle has been cancelled.');
            writeDb($db);
            sendJson(200, ['member' => sanitizeMember($m)]);
        }
    }
    sendJson(404, ['error' => 'Member not found.']);
}

if ($method === 'GET' && $route === '/member/notifications/feed') {
    $session = requireAuth();
    $db = readDb();
    $items = ($session['role'] ?? '') === 'admin'
        ? $db['memberNotifications']
        : array_values(array_filter($db['memberNotifications'], static fn($n) => ($n['memberId'] ?? '') === $session['sub']));
    sendJson(200, ['items' => $items]);
}

if ($method === 'PATCH' && preg_match('#^/member/notifications/([^/]+)/read$#', $route, $m)) {
    $session = requireAuth();
    $id = urldecode($m[1]);
    $db = readDb();
    foreach ($db['memberNotifications'] as &$n) {
        if ($n['id'] === $id && (($session['role'] ?? '') === 'admin' || $n['memberId'] === $session['sub'])) {
            $n['read'] = true;
            writeDb($db);
            sendJson(200, ['ok' => true, 'item' => $n]);
        }
    }
    sendJson(404, ['error' => 'Notification not found.']);
}

if ($method === 'GET' && $route === '/member/notifications') {
    $session = requireAuth();
    $db = readDb();
    $logs = ($session['role'] ?? '') === 'admin'
        ? $db['notificationLogs']
        : array_values(array_filter($db['notificationLogs'], static fn($n) => ($n['sellerEmail'] ?? '') === ($session['email'] ?? '')));
    sendJson(200, ['notifications' => $logs]);
}

if ($method === 'POST' && $route === '/push/subscribe') {
    $session = requireAuth();
    $body = readJsonBody();
    $db = readDb();
    $ep = substr((string) ($body['endpoint'] ?? ('browser-push://' . $session['sub'])), 0, 300);
    $found = false;
    foreach ($db['pushSubscriptions'] as $s) {
        if ($s['memberId'] === $session['sub'] && $s['endpoint'] === $ep) { $found = true; break; }
    }
    if (!$found) {
        array_unshift($db['pushSubscriptions'], [
            'id' => 'push-' . time(),
            'memberId' => $session['sub'],
            'endpoint' => $ep,
            'deviceLabel' => substr((string) ($body['deviceLabel'] ?? 'Web Browser'), 0, 120),
            'createdAt' => gmdate('c'),
        ]);
        $db['pushSubscriptions'] = array_slice($db['pushSubscriptions'], 0, 200);
        writeDb($db);
    }
    sendJson(200, ['ok' => true]);
}

if ($method === 'POST' && $route === '/push/test') {
    $session = requireAuth();
    $body = readJsonBody();
    $db = readDb();
    $item = pushMemberNotification(
        $db,
        $session['sub'],
        'subscription',
        (string) ($body['title'] ?? 'Subscription Status Alert'),
        (string) ($body['body'] ?? 'Push notifications are active for your membership and PayPal billing status.')
    );
    writeDb($db);
    sendJson(200, ['ok' => true, 'item' => $item]);
}

// LISTINGS & CSV FEEDS
if ($method === 'POST' && $route === '/listings') {
    $session = requireAuth();
    $body = readJsonBody();
    if (empty($body['make']) || empty($body['model']) || empty($body['description'])) {
        sendJson(400, ['error' => 'Make, model, and description are required.']);
    }
    $db = readDb();
    $member = null;
    if (($session['role'] ?? '') === 'member') {
        foreach ($db['members'] as $m) {
            if ($m['id'] === $session['sub']) { $member = $m; break; }
        }
    }
    if ($member && isset($member['maxListings']) && $member['maxListings'] !== null) {
        $count = count(array_filter($db['vehicles'], static fn($v) => ($v['ownerId'] ?? '') === $member['id']));
        if ($count >= (int) $member['maxListings']) {
            sendJson(403, ['error' => "Your {$member['tierName']} plan supports up to {$member['maxListings']} active listings. Upgrade your tier in Member Dashboard to add more."]);
        }
    }
    $vCheck = sanitizeSellerVideoUrl((string) ($body['video360Url'] ?? ''));
    if (!$vCheck['valid']) {
        sendJson(400, ['error' => $vCheck['error']]);
    }
    $imgs = is_array($body['images'] ?? null) ? array_slice($body['images'], 0, MAX_IMAGES_PER_LISTING) : [];
    $listingId = (string) ($body['id'] ?? ('veh-' . time()));
    $listing = [
        'id' => $listingId,
        'ownerId' => $member ? $member['id'] : $session['sub'],
        'stockNumber' => (string) ($body['stockNumber'] ?? ('STK-' . substr((string) time(), -5))),
        'title' => (string) ($body['title'] ?? trim(($body['year'] ?? 2024) . ' ' . $body['make'] . ' ' . $body['model'])),
        'make' => trim((string) $body['make']),
        'model' => trim((string) $body['model']),
        'trim' => !empty($body['trim']) ? trim((string) $body['trim']) : null,
        'year' => (int) ($body['year'] ?? 2024),
        'price' => max(0, (int) ($body['price'] ?? 0)),
        'discountPrice' => !empty($body['discountPrice']) ? (int) $body['discountPrice'] : null,
        'currency' => 'USD',
        'country' => (string) ($body['country'] ?? ($member['country'] ?? 'United States')),
        'city' => (string) ($body['city'] ?? ($member['city'] ?? 'Austin, TX')),
        'mileage' => max(0, (int) ($body['mileage'] ?? 0)),
        'mileageUnit' => ($body['mileageUnit'] ?? '') === 'mi' ? 'mi' : 'km',
        'bodyType' => (string) ($body['bodyType'] ?? 'SUV'),
        'transmission' => (string) ($body['transmission'] ?? 'Automatic'),
        'fuelType' => (string) ($body['fuelType'] ?? 'Petrol'),
        'drivetrain' => (string) ($body['drivetrain'] ?? 'AWD'),
        'exteriorColor' => (string) ($body['exteriorColor'] ?? 'Unspecified'),
        'runningCondition' => (string) ($body['runningCondition'] ?? 'Runs & Drives'),
        'condition' => (string) ($body['condition'] ?? 'Used'),
        'sellerType' => $member['accountType'] ?? ($body['sellerType'] ?? 'Private Seller'),
        'sellerName' => $member ? ($member['companyName'] ?: $member['fullName']) : ($body['sellerName'] ?? $session['username']),
        'sellerContact' => (string) ($body['sellerContact'] ?? ($member['email'] ?? $session['email'])),
        'sellerLogo' => $member['logoUrl'] ?? ($body['sellerLogo'] ?? ''),
        'description' => trim((string) $body['description']),
        'highlights' => is_array($body['highlights'] ?? null) ? $body['highlights'] : [],
        'images' => count($imgs) > 0 ? $imgs : ['/src/assets/images/porsche_gt3_front_1795720143595.jpg'],
        'video360Url' => $vCheck['value'] ?: ('turntable://' . $listingId),
        'video360Label' => (string) ($body['video360Label'] ?? 'Seller-Provided Walkaround Video'),
        'featured' => false,
        'viewCount' => 0,
        'inquiryCount' => 0,
        'createdAt' => gmdate('Y-m-d'),
    ];
    array_unshift($db['vehicles'], $listing);
    if (!in_array(strtolower($listing['bodyType']), array_map('strtolower', $db['vehicleTypes']), true)) {
        $db['vehicleTypes'][] = $listing['bodyType'];
    }
    writeDb($db);
    sendJson(201, ['listing' => $listing, 'vehicleTypes' => $db['vehicleTypes']]);
}

if ($method === 'PUT' && preg_match('#^/listings/([^/]+)$#', $route, $m)) {
    $session = requireAuth();
    $id = urldecode($m[1]);
    $patch = readJsonBody();
    $db = readDb();
    foreach ($db['vehicles'] as &$l) {
        if ($l['id'] === $id) {
            if (($session['role'] ?? '') !== 'admin' && ($l['ownerId'] ?? '') !== $session['sub']) {
                sendJson(403, ['error' => 'You can only edit your own vehicle listings.']);
            }
            if (!empty($patch['video360Url'])) {
                $vChk = sanitizeSellerVideoUrl((string) $patch['video360Url']);
                if (!$vChk['valid']) sendJson(400, ['error' => $vChk['error']]);
                $l['video360Url'] = $vChk['value'];
            }
            foreach (['stockNumber', 'make', 'model', 'trim', 'bodyType', 'transmission', 'fuelType', 'drivetrain', 'condition', 'country', 'city', 'exteriorColor', 'runningCondition', 'description', 'video360Label'] as $k) {
                if (isset($patch[$k]) && is_string($patch[$k])) $l[$k] = trim($patch[$k]);
            }
            if (isset($patch['year'])) $l['year'] = (int) $patch['year'];
            if (isset($patch['mileage'])) $l['mileage'] = max(0, (int) $patch['mileage']);
            if (isset($patch['mileageUnit']) && in_array($patch['mileageUnit'], ['km', 'mi'], true)) $l['mileageUnit'] = $patch['mileageUnit'];
            if (isset($patch['price'])) $l['price'] = max(0, (int) $patch['price']);
            if (array_key_exists('discountPrice', $patch)) {
                $l['discountPrice'] = ($patch['discountPrice'] && (int) $patch['discountPrice'] > 0) ? (int) $patch['discountPrice'] : null;
            }
            if (is_array($patch['images'] ?? null) && count($patch['images']) > 0) {
                $l['images'] = array_slice($patch['images'], 0, MAX_IMAGES_PER_LISTING);
            }
            if (is_array($patch['highlights'] ?? null)) $l['highlights'] = $patch['highlights'];
            $l['title'] = trim($l['year'] . ' ' . $l['make'] . ' ' . $l['model'] . (!empty($l['trim']) ? ' ' . $l['trim'] : ''));
            writeDb($db);
            sendJson(200, ['listing' => $l, 'vehicleTypes' => $db['vehicleTypes']]);
        }
    }
    sendJson(404, ['error' => 'Listing not found.']);
}

if ($method === 'DELETE' && preg_match('#^/listings/([^/]+)$#', $route, $m)) {
    $session = requireAuth();
    $id = urldecode($m[1]);
    $db = readDb();
    foreach ($db['vehicles'] as $idx => $l) {
        if ($l['id'] === $id) {
            if (($session['role'] ?? '') !== 'admin' && ($l['ownerId'] ?? '') !== $session['sub']) {
                sendJson(403, ['error' => 'You can only delete your own vehicle listings.']);
            }
            array_splice($db['vehicles'], $idx, 1);
            writeDb($db);
            sendJson(200, ['deleted' => true]);
        }
    }
    sendJson(404, ['error' => 'Listing not found.']);
}

if ($method === 'POST' && $route === '/member/feed/import-csv') {
    $session = requireAuth();
    $db = readDb();
    if (empty($db['securityConfig']['csvAutofeedEnabled'])) sendJson(403, ['error' => 'CSV Autofeed disabled by Admin.']);
    $body = readJsonBody();
    $csvText = (string) ($body['csvText'] ?? '');
    $member = null;
    foreach ($db['members'] as &$m) {
        if ($m['id'] === $session['sub']) { $member = &$m; break; }
    }
    if ($member && !memberTierHasFeature($db, $member, 'feat-csv-manual')) {
        sendJson(403, ['error' => "CSV Bulk Upload is currently turned off for your {$member['tierName']} tier."]);
    }
    try {
        $res = processCsvFeedPhp($csvText, [
            'ownerId' => $member ? $member['id'] : $session['sub'],
            'sellerName' => $member ? ($member['companyName'] ?: $member['fullName']) : $session['username'],
            'sellerContact' => $member['email'] ?? $session['email'],
            'sellerEmail' => $member['email'] ?? $session['email'],
            'sellerLogo' => $member['logoUrl'] ?? '',
            'country' => $member['country'] ?? 'United States',
            'city' => $member['city'] ?? 'Austin, TX',
            'sellerType' => $member['accountType'] ?? 'Dealership',
        ], (string) ($db['feeConfig']['adminNotificationEmail'] ?? DEFAULT_ADMIN_EMAIL), 'csv-upload');
    } catch (Throwable $e) {
        sendJson(400, ['error' => $e->getMessage()]);
    }
    if ($member && isset($member['maxListings']) && $member['maxListings'] !== null) {
        $cur = count(array_filter($db['vehicles'], static fn($v) => ($v['ownerId'] ?? '') === $member['id']));
        $avail = max(0, (int) $member['maxListings'] - $cur);
        if (count($res['importedListings']) > $avail) {
            sendJson(403, ['error' => "Only {$avail} listing slot(s) remaining on {$member['tierName']}."]);
        }
    }
    $db['vehicles'] = array_merge($res['importedListings'], $db['vehicles']);
    foreach ($res['discoveredTypes'] as $dt) {
        if (!in_array(strtolower($dt), array_map('strtolower', $db['vehicleTypes']), true)) $db['vehicleTypes'][] = $dt;
    }
    if ($member) $member['lastFeedSyncAt'] = gmdate('c');
    if ($res['notification']) array_unshift($db['notificationLogs'], $res['notification']);
    writeDb($db);
    sendJson(201, [
        'importedCount' => count($res['importedListings']),
        'importedListings' => $res['importedListings'],
        'discoveredTypes' => $res['discoveredTypes'],
        'vehicleTypes' => $db['vehicleTypes'],
        'errorCount' => count($res['errorRows']),
        'errorRows' => $res['errorRows'],
        'notification' => $res['notification'],
    ]);
}

if ($method === 'POST' && $route === '/member/feed/fetch-url') {
    $session = requireAuth();
    $db = readDb();
    if (empty($db['securityConfig']['csvAutofeedEnabled'])) sendJson(403, ['error' => 'CSV Feed Fetch disabled by Admin.']);
    $body = readJsonBody();
    $feedUrl = trim((string) ($body['feedUrl'] ?? ''));
    $member = null;
    foreach ($db['members'] as &$m) {
        if ($m['id'] === $session['sub']) { $member = &$m; break; }
    }
    if ($member && !memberTierHasFeature($db, $member, 'feat-csv-autofeed')) {
        sendJson(403, ['error' => "Automated Website / DMS Feed Sync is not enabled on your {$member['tierName']} plan."]);
    }
    try {
        if ($feedUrl === '/api/sample-dealer-feed.csv') {
            $csvText = "Stock Number,Year,Make,Model,Trim,Color,Running Condition,Price,Discount Price,Description,Mileage,Type\n"
                . "SCOT-911S,2024,Porsche,911,Carrera S,Chalk Gray,Runs & Drives · Mint,159000,141500,Clean Carfax 992 Carrera S.,4100,Coupe\n"
                . "SCOT-LC300,2024,Toyota,Land Cruiser,ZX V6 Twin-Turbo,Pearl White,Runs & Drives · Like New,108000,97200,Full-option ZX trim.,6200,Truck SUV\n";
        } else {
            $safeUrl = validateExternalFeedUrl($feedUrl);
            if (!function_exists('curl_init')) throw new RuntimeException('PHP cURL extension is required for remote feed fetch.');
            $ch = curl_init($safeUrl);
            curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_FOLLOWLOCATION => false]);
            $csvText = (string) curl_exec($ch);
            $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code < 200 || $code >= 300 || trim($csvText) === '') {
                throw new RuntimeException("Feed provider returned HTTP {$code}.");
            }
        }
        $res = processCsvFeedPhp($csvText, [
            'ownerId' => $member ? $member['id'] : $session['sub'],
            'sellerName' => $member ? ($member['companyName'] ?: $member['fullName']) : $session['username'],
            'sellerContact' => $member['email'] ?? $session['email'],
            'sellerEmail' => $member['email'] ?? $session['email'],
            'sellerLogo' => $member['logoUrl'] ?? '',
            'country' => $member['country'] ?? 'United States',
            'city' => $member['city'] ?? 'Austin, TX',
            'sellerType' => $member['accountType'] ?? 'Dealership',
        ], (string) ($db['feeConfig']['adminNotificationEmail'] ?? DEFAULT_ADMIN_EMAIL), 'auto-fetch');
    } catch (Throwable $e) {
        sendJson(400, ['error' => $e->getMessage()]);
    }
    if ($member && isset($member['maxListings']) && $member['maxListings'] !== null) {
        $cur = count(array_filter($db['vehicles'], static fn($v) => ($v['ownerId'] ?? '') === $member['id']));
        $avail = max(0, (int) $member['maxListings'] - $cur);
        if (count($res['importedListings']) > $avail) {
            sendJson(403, ['error' => "Only {$avail} listing slot(s) remaining on {$member['tierName']}."]);
        }
    }
    $db['vehicles'] = array_merge($res['importedListings'], $db['vehicles']);
    if ($member) {
        $member['feedUrl'] = $feedUrl;
        $member['lastFeedSyncAt'] = gmdate('c');
    }
    if ($res['notification']) array_unshift($db['notificationLogs'], $res['notification']);
    writeDb($db);
    sendJson(201, [
        'importedCount' => count($res['importedListings']),
        'importedListings' => $res['importedListings'],
        'discoveredTypes' => $res['discoveredTypes'],
        'vehicleTypes' => $db['vehicleTypes'],
        'errorCount' => count($res['errorRows']),
        'errorRows' => $res['errorRows'],
        'notification' => $res['notification'],
    ]);
}

// LEADS & AI CONCIERGE
if ($method === 'POST' && $route === '/leads') {
    $body = readJsonBody();
    $db = readDb();
    if (!empty($db['securityConfig']['formAntiBotEnabled'])) {
        $chk = verifyBotProofPayload($db, $body['botProof'] ?? null);
        if (!$chk['ok']) {
            $db['botAuditStats']['failedBotChallenges']++;
            writeDb($db);
            sendJson(400, ['error' => $chk['reason']]);
        }
        $db['botAuditStats']['verifiedHumanSubmissions']++;
    }
    $name = trim((string) ($body['customerName'] ?? ''));
    $email = strtolower(trim((string) ($body['customerEmail'] ?? '')));
    $phone = trim((string) ($body['customerPhone'] ?? ''));
    if (strlen($name) < 2) sendJson(400, ['error' => 'Please provide your name.']);
    if ($email === '' && $phone === '') sendJson(400, ['error' => 'Please provide email or phone.']);

    $vehicleId = !empty($body['vehicleId']) ? trim((string) $body['vehicleId']) : null;
    $ownerId = null;
    foreach ($db['vehicles'] as &$v) {
        if ($vehicleId !== null && $v['id'] === $vehicleId) {
            $v['inquiryCount'] = ((int) ($v['inquiryCount'] ?? 0)) + 1;
            $ownerId = $v['ownerId'] ?? null;
            break;
        }
    }
    unset($v);

    $adminEmail = (string) ($db['feeConfig']['adminNotificationEmail'] ?? DEFAULT_ADMIN_EMAIL);
    $lead = [
        'id' => 'lead-' . time() . '-' . bin2hex(random_bytes(2)),
        'customerName' => substr($name, 0, 120),
        'customerEmail' => substr($email, 0, 160),
        'customerPhone' => substr($phone, 0, 50),
        'preferredVehicle' => substr(trim((string) ($body['preferredVehicle'] ?? 'General Vehicle Inquiry')), 0, 160),
        'vehicleId' => $vehicleId,
        'ownerId' => $ownerId,
        'budgetUsd' => !empty($body['budgetUsd']) ? (int) $body['budgetUsd'] : null,
        'country' => substr(trim((string) ($body['country'] ?? 'Unspecified')), 0, 80),
        'notes' => substr(trim((string) ($body['notes'] ?? '')), 0, 1200),
        'source' => ($body['source'] ?? '') === 'ai-chatbot' ? 'ai-chatbot' : 'lead-form',
        'status' => 'New',
        'adminEmail' => $adminEmail,
        'deliveryChannel' => 'php-mail',
        'deliveryStatus' => 'Processed via GoDaddy PHP Lead Router',
        'createdAt' => gmdate('c'),
    ];
    sendOutboundEmail($adminEmail, "New Buyer Lead: {$lead['customerName']}", "<p>{$lead['customerName']} ({$lead['customerEmail']} / {$lead['customerPhone']}) inquired about {$lead['preferredVehicle']}.</p>");
    array_unshift($db['leads'], $lead);
    if ($ownerId) {
        foreach ($db['members'] as $owner) {
            if ($owner['id'] === $ownerId) {
                pushMemberNotification($db, $owner['id'], 'lead', 'New Inquiry: ' . $lead['preferredVehicle'], "{$lead['customerName']} requested details.");
                if (($owner['preferences']['emailLeadAlerts'] ?? true) !== false) {
                    triggerAutomatedWorkflow($db, 'new_lead', $owner['email'], [
                        'customerName' => $lead['customerName'],
                        'customerEmail' => $lead['customerEmail'],
                        'preferredVehicle' => $lead['preferredVehicle'],
                    ]);
                }
                break;
            }
        }
    }
    writeDb($db);
    sendJson(201, ['lead' => $lead]);
}

if ($method === 'POST' && ($route === '/assistant/chat' || $route === '/assistant/smart-compare')) {
    $geminiKey = cfg('GEMINI_API_KEY', '');
    if ($geminiKey === '' || $geminiKey === 'MY_GEMINI_API_KEY') {
        sendJson(503, ['error' => 'AI Concierge requires GEMINI_API_KEY configured in api/config.php. Buyers can still submit direct inquiries via Quick Lead.']);
    }
    sendJson(503, ['error' => 'Please use the Quick Lead inquiry form on shared PHP hosting.']);
}

if ($method === 'GET' && $route === '/media/stream-video') {
    $rawUrl = trim((string) ($_GET['url'] ?? ''));
    try {
        $safe = validateExternalFeedUrl($rawUrl);
        header('Location: ' . $safe, true, 302);
        exit;
    } catch (Throwable $e) {
        sendJson(400, ['error' => $e->getMessage()]);
    }
}

// ADMIN AUTH & CLAIM
if ($method === 'GET' && $route === '/admin/status') {
    $db = readDb();
    $envPass = cfg('ADMIN_PASSCODE', '');
    sendJson(200, [
        'configured' => $envPass !== '' || !empty($db['adminCredential']),
        'source' => $envPass !== '' ? 'env' : (!empty($db['adminCredential']) ? 'stored' : 'unclaimed'),
        'mfaEnabled' => !empty($db['adminMfa']['enabled']),
        'expectedUsername' => DEFAULT_ADMIN_USERNAME,
    ]);
}

if ($method === 'POST' && $route === '/admin/claim') {
    $db = readDb();
    if (cfg('ADMIN_PASSCODE', '') !== '' || !empty($db['adminCredential'])) {
        sendJson(403, ['error' => 'Admin password is already configured.']);
    }
    $body = readJsonBody();
    $user = trim((string) ($body['username'] ?? DEFAULT_ADMIN_USERNAME));
    $pw = trim((string) ($body['passcode'] ?? ''));
    if (strtolower($user) !== strtolower(DEFAULT_ADMIN_USERNAME) || strlen($pw) < 8) {
        sendJson(400, ['error' => 'Enter your configured admin username and an 8+ character password.']);
    }
    $db['adminCredential'] = [
        'bcrypt' => password_hash($pw, PASSWORD_BCRYPT),
        'claimedAt' => gmdate('c'),
    ];
    writeDb($db);
    $token = signSessionToken([
        'sub' => 'admin-owner',
        'role' => 'admin',
        'username' => DEFAULT_ADMIN_USERNAME,
        'email' => (string) ($db['feeConfig']['adminNotificationEmail'] ?? DEFAULT_ADMIN_EMAIL),
        'exp' => ((int) (microtime(true) * 1000)) + 12 * 3600 * 1000,
    ]);
    sendJson(200, ['token' => $token, 'role' => 'admin', 'username' => DEFAULT_ADMIN_USERNAME, 'email' => $db['feeConfig']['adminNotificationEmail'] ?? DEFAULT_ADMIN_EMAIL]);
}

if ($method === 'POST' && $route === '/admin/login') {
    $body = readJsonBody();
    $user = trim((string) ($body['username'] ?? ''));
    $pass = trim((string) ($body['passcode'] ?? ''));
    $totp = trim((string) ($body['totpCode'] ?? ''));
    if ($user === '' || $pass === '') sendJson(400, ['error' => 'Admin username and password are required.']);
    if (strtolower($user) !== strtolower(DEFAULT_ADMIN_USERNAME)) sendJson(401, ['error' => 'Invalid admin username or password.']);

    $db = readDb();
    $envPass = cfg('ADMIN_PASSCODE', '');
    $valid = false;
    if ($envPass !== '') {
        $valid = hash_equals($envPass, $pass);
    } elseif (!empty($db['adminCredential']['bcrypt'])) {
        $valid = password_verify($pass, (string) $db['adminCredential']['bcrypt']);
    } else {
        sendJson(401, ['error' => 'Admin password not initialized yet. Set ADMIN_PASSCODE in api/config.php or claim your password on first login.']);
    }
    if (!$valid) sendJson(401, ['error' => 'Invalid admin username or password.']);

    if (!empty($db['adminMfa']['enabled']) && !empty($db['adminMfa']['secret'])) {
        if ($totp === '') sendJson(200, ['mfaRequired' => true]);
        if (!verifyTotp((string) $db['adminMfa']['secret'], $totp)) {
            sendJson(401, ['error' => 'Invalid 6-digit Authenticator code.']);
        }
    }

    $token = signSessionToken([
        'sub' => 'admin-owner',
        'role' => 'admin',
        'username' => DEFAULT_ADMIN_USERNAME,
        'email' => (string) ($db['feeConfig']['adminNotificationEmail'] ?? DEFAULT_ADMIN_EMAIL),
        'exp' => ((int) (microtime(true) * 1000)) + 12 * 3600 * 1000,
    ]);
    sendJson(200, ['token' => $token, 'role' => 'admin', 'username' => DEFAULT_ADMIN_USERNAME, 'email' => $db['feeConfig']['adminNotificationEmail'] ?? DEFAULT_ADMIN_EMAIL]);
}

// ADMIN PROTECTED ROUTES
if ($method === 'GET' && $route === '/admin/mfa/status') {
    requireAdmin();
    $db = readDb();
    sendJson(200, ['enabled' => !empty($db['adminMfa']['enabled']), 'pendingSetup' => !empty($db['adminMfa']['pendingSecret'])]);
}

if ($method === 'POST' && $route === '/admin/mfa/setup') {
    requireAdmin();
    $db = readDb();
    $secret = generateBase32Secret(20);
    $db['adminMfa']['pendingSecret'] = $secret;
    writeDb($db);
    $otpauth = 'otpauth://totp/' . rawurlencode('AutoGrid Global') . ':' . rawurlencode(DEFAULT_ADMIN_USERNAME) . "?secret={$secret}&issuer=AutoGrid%20Global";
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><rect width="200" height="80" fill="#f8fafc" stroke="#cbd5e1"/><text x="100" y="34" font-family="sans-serif" font-size="11" text-anchor="middle" fill="#0f172a">Enter Manual Secret Below</text><text x="100" y="54" font-family="monospace" font-size="10" text-anchor="middle" fill="#475569">TOTP 2FA Ready</text></svg>';
    sendJson(200, [
        'qrDataUrl' => 'data:image/svg+xml;base64,' . base64_encode($svg),
        'manualSecret' => $secret,
        'otpauthUri' => $otpauth,
    ]);
}

if ($method === 'POST' && $route === '/admin/mfa/verify-enable') {
    requireAdmin();
    $body = readJsonBody();
    $db = readDb();
    $pending = (string) ($db['adminMfa']['pendingSecret'] ?? '');
    if ($pending === '' || !verifyTotp($pending, (string) ($body['totpCode'] ?? ''))) {
        sendJson(401, ['error' => 'Invalid 6-digit code.']);
    }
    $db['adminMfa'] = ['enabled' => true, 'secret' => $pending, 'pendingSecret' => null];
    writeDb($db);
    sendJson(200, ['enabled' => true]);
}

if ($method === 'POST' && $route === '/admin/mfa/disable') {
    requireAdmin();
    $body = readJsonBody();
    $db = readDb();
    if (!empty($db['adminMfa']['enabled']) && !verifyTotp((string) $db['adminMfa']['secret'], (string) ($body['totpCode'] ?? ''))) {
        sendJson(401, ['error' => 'Enter your current 6-digit Authenticator code to disable 2FA.']);
    }
    $db['adminMfa'] = ['enabled' => false, 'secret' => null, 'pendingSecret' => null];
    writeDb($db);
    sendJson(200, ['enabled' => false]);
}

if ($method === 'PUT' && $route === '/admin/fees') {
    requireAdmin();
    $body = readJsonBody();
    $db = readDb();
    $db['feeConfig']['trialDays'] = max(0, min(90, (int) ($body['trialDays'] ?? $db['feeConfig']['trialDays'])));
    $db['feeConfig']['featuredBoostUsd'] = max(0, (int) ($body['featuredBoostUsd'] ?? $db['feeConfig']['featuredBoostUsd']));
    if (!empty($body['adminNotificationEmail']) && filter_var($body['adminNotificationEmail'], FILTER_VALIDATE_EMAIL)) {
        $db['feeConfig']['adminNotificationEmail'] = trim((string) $body['adminNotificationEmail']);
    }
    $db['feeConfig']['updatedAt'] = gmdate('Y-m-d');
    writeDb($db);
    sendJson(200, ['fees' => $db['feeConfig']]);
}

if ($method === 'PUT' && $route === '/admin/tiers') {
    requireAdmin();
    $body = readJsonBody();
    if (!is_array($body['tiers'] ?? null) || count($body['tiers']) === 0) {
        sendJson(400, ['error' => 'tiers array is required.']);
    }
    $db = readDb();
    $sanitized = [];
    foreach ($body['tiers'] as $t) {
        $tid = in_array($t['id'] ?? '', ['small', 'large'], true) ? $t['id'] : 'medium';
        $feats = [];
        foreach ((array) ($t['features'] ?? []) as $f) {
            $feats[] = [
                'id' => substr(trim((string) ($f['id'] ?? 'feat-' . time())), 0, 60),
                'label' => substr(trim((string) ($f['label'] ?? 'Feature')), 0, 100),
                'description' => substr(trim((string) ($f['description'] ?? '')), 0, 320),
                'enabled' => !empty($f['enabled']),
            ];
        }
        $sanitized[] = [
            'id' => $tid,
            'name' => substr(trim((string) ($t['name'] ?? $tid)), 0, 60),
            'tagline' => substr(trim((string) ($t['tagline'] ?? '')), 0, 160),
            'monthlyPriceUsd' => max(1, (int) ($t['monthlyPriceUsd'] ?? 49)),
            'maxListings' => (!isset($t['maxListings']) || $t['maxListings'] === null || (int) $t['maxListings'] <= 0) ? null : (int) $t['maxListings'],
            'isPopular' => !empty($t['isPopular']),
            'paypalPlanId' => trim((string) ($t['paypalPlanId'] ?? '')),
            'features' => $feats,
        ];
    }
    $db['tiers'] = $sanitized;
    foreach ($db['members'] as &$m) {
        foreach ($sanitized as $t) {
            if ($t['id'] === $m['tier']) {
                $m['tierName'] = $t['name'];
                $m['maxListings'] = $t['maxListings'];
            }
        }
    }
    unset($m);
    writeDb($db);
    sendJson(200, ['tiers' => $db['tiers']]);
}

if ($method === 'POST' && $route === '/admin/paypal/sync-plans') {
    requireAdmin();
    $db = readDb();
    if (!isPayPalApiConfigured()) {
        sendJson(200, [
            'tiers' => $db['tiers'],
            'syncedCount' => 0,
            'message' => 'PAYPAL_CLIENT_ID & PAYPAL_CLIENT_SECRET are not set in api/config.php yet — hosted PayPal recurring checkout links remain active.',
        ]);
    }
    $synced = 0;
    foreach ($db['tiers'] as &$t) {
        if (ensurePayPalProductAndPlan($db, $t)) $synced++;
    }
    unset($t);
    writeDb($db);
    sendJson(200, ['tiers' => $db['tiers'], 'syncedCount' => $synced, 'message' => "Synced {$synced} PayPal recurring plan(s)."]);
}

if ($method === 'GET' && $route === '/admin/analytics') {
    requireAdmin();
    $db = readDb();
    sendJson(200, ['analytics' => computeAdminAnalytics($db)]);
}

if ($method === 'GET' && $route === '/admin/workflows') {
    requireAdmin();
    $db = readDb();
    sendJson(200, ['workflows' => $db['emailWorkflows'], 'logs' => $db['emailDispatchLogs']]);
}

if ($method === 'PUT' && $route === '/admin/workflows') {
    requireAdmin();
    $body = readJsonBody();
    if (!is_array($body['workflows'] ?? null)) sendJson(400, ['error' => 'workflows array is required.']);
    $db = readDb();
    $db['emailWorkflows'] = array_map(static fn($w) => [
        'id' => (string) ($w['id'] ?? ''),
        'key' => (string) ($w['key'] ?? ''),
        'name' => substr(trim((string) ($w['name'] ?? '')), 0, 100),
        'triggerDescription' => substr(trim((string) ($w['triggerDescription'] ?? '')), 0, 260),
        'subject' => substr(trim((string) ($w['subject'] ?? '')), 0, 200),
        'bodyTemplate' => substr(trim((string) ($w['bodyTemplate'] ?? '')), 0, 2000),
        'enabled' => !empty($w['enabled']),
        'sentCount' => (int) ($w['sentCount'] ?? 0),
        'lastTriggeredAt' => $w['lastTriggeredAt'] ?? null,
    ], $body['workflows']);
    writeDb($db);
    sendJson(200, ['workflows' => $db['emailWorkflows']]);
}

if ($method === 'POST' && $route === '/admin/workflows/test') {
    requireAdmin();
    $body = readJsonBody();
    $db = readDb();
    $wfId = (string) ($body['workflowId'] ?? '');
    $recipient = trim((string) ($body['toEmail'] ?? ($db['feeConfig']['adminNotificationEmail'] ?? DEFAULT_ADMIN_EMAIL)));
    foreach ($db['emailWorkflows'] as &$w) {
        if ($w['id'] === $wfId) {
            $prev = $w['enabled'];
            $w['enabled'] = true;
            $log = triggerAutomatedWorkflow($db, $w['key'], $recipient, [
                'fullName' => 'Sample Member',
                'username' => 'Scot99',
                'tierName' => 'Medium Lot',
                'priceUsd' => 129,
                'daysRemaining' => 3,
                'payerName' => 'Sample Dealer',
                'amountUsd' => 129,
                'purposeLabel' => 'Medium Lot Monthly Membership',
                'referenceCode' => 'PP-TEST99',
                'customerName' => 'Alex Buyer',
                'customerEmail' => 'buyer@example.com',
                'preferredVehicle' => '2024 Porsche 911 GT3',
            ]);
            $w['enabled'] = $prev;
            writeDb($db);
            sendJson(200, ['log' => $log]);
        }
    }
    sendJson(404, ['error' => 'Workflow rule not found.']);
}

if ($method === 'GET' && $route === '/admin/payments') {
    requireAdmin();
    $db = readDb();
    $pc = $db['paymentConfig'];
    $pc['apiCredentialsConfigured'] = isPayPalApiConfigured();
    sendJson(200, ['paymentConfig' => $pc, 'payments' => $db['payments']]);
}

if ($method === 'PUT' && $route === '/admin/payment-config') {
    requireAdmin();
    $body = readJsonBody();
    $db = readDb();
    if (isset($body['paypalEnabled'])) $db['paymentConfig']['paypalEnabled'] = (bool) $body['paypalEnabled'];
    if (isset($body['paypalEmail'])) $db['paymentConfig']['paypalEmail'] = trim((string) $body['paypalEmail']);
    if (isset($body['paypalMeHandle'])) $db['paymentConfig']['paypalMeHandle'] = trim((string) $body['paypalMeHandle']);
    $db['paymentConfig']['paypalMode'] = ($body['paypalMode'] ?? '') === 'live' ? 'live' : 'sandbox';
    $db['paymentConfig']['apiCredentialsConfigured'] = isPayPalApiConfigured();
    $db['paymentConfig']['updatedAt'] = gmdate('Y-m-d');
    writeDb($db);
    sendJson(200, ['paymentConfig' => $db['paymentConfig']]);
}

if ($method === 'PATCH' && preg_match('#^/admin/payments/([^/]+)$#', $route, $m)) {
    requireAdmin();
    $id = urldecode($m[1]);
    $body = readJsonBody();
    $status = (string) ($body['status'] ?? '');
    if (!in_array($status, ['Pending', 'Awaiting Confirmation', 'Paid', 'Failed', 'Refunded'], true)) {
        sendJson(400, ['error' => 'Invalid payment status.']);
    }
    $db = readDb();
    foreach ($db['payments'] as &$p) {
        if ($p['id'] === $id) {
            $p['status'] = $status;
            if (isset($body['externalTxNote'])) $p['externalTxNote'] = substr(trim((string) $body['externalTxNote']), 0, 240);
            $p['updatedAt'] = gmdate('c');
            if ($status === 'Paid' && !empty($p['memberId']) && in_array($p['purpose'], ['tier_small', 'tier_medium', 'tier_large'], true)) {
                $tid = $p['tierId'] ?? str_replace('tier_', '', $p['purpose']);
                foreach ($db['members'] as &$mem) {
                    if ($mem['id'] === $p['memberId']) {
                        $mem['tier'] = $tid;
                        $mem['status'] = 'active';
                        $mem['priceUsd'] = (int) $p['amountUsd'];
                        $mem['nextBillingAt'] = gmdate('c', time() + 30 * 86400);
                        break;
                    }
                }
                unset($mem);
            } elseif ($status === 'Paid' && $p['purpose'] === 'featured_boost' && !empty($p['vehicleId'])) {
                foreach ($db['vehicles'] as &$v) {
                    if ($v['id'] === $p['vehicleId']) { $v['featured'] = true; break; }
                }
                unset($v);
            }
            writeDb($db);
            sendJson(200, ['payment' => $p]);
        }
    }
    sendJson(404, ['error' => 'Payment transaction not found.']);
}

if ($method === 'DELETE' && preg_match('#^/admin/payments/([^/]+)$#', $route, $m)) {
    requireAdmin();
    $id = urldecode($m[1]);
    $db = readDb();
    $db['payments'] = array_values(array_filter($db['payments'], static fn($p) => $p['id'] !== $id));
    writeDb($db);
    sendJson(200, ['deleted' => true]);
}

if ($method === 'PUT' && $route === '/admin/vehicle-types') {
    requireAdmin();
    $body = readJsonBody();
    $types = array_values(array_unique(array_filter(array_map(static fn($t) => substr(trim((string) $t), 0, 60), (array) ($body['vehicleTypes'] ?? [])))));
    $db = readDb();
    if (count($types) > 0) $db['vehicleTypes'] = $types;
    writeDb($db);
    sendJson(200, ['vehicleTypes' => $db['vehicleTypes']]);
}

if ($method === 'GET' && $route === '/admin/changelog') {
    requireAdmin();
    $db = readDb();
    sendJson(200, ['entries' => $db['changelog'], 'notes' => $db['roadmapNotes']]);
}

if ($method === 'POST' && $route === '/admin/notes') {
    requireAdmin();
    $body = readJsonBody();
    $txt = trim((string) ($body['text'] ?? ''));
    if ($txt === '') sendJson(400, ['error' => 'Note text is required.']);
    $db = readDb();
    $note = ['id' => 'note-' . time(), 'text' => substr($txt, 0, 400), 'completed' => false, 'createdAt' => gmdate('Y-m-d')];
    array_unshift($db['roadmapNotes'], $note);
    writeDb($db);
    sendJson(201, ['note' => $note]);
}

if ($method === 'PATCH' && preg_match('#^/admin/notes/([^/]+)$#', $route, $m)) {
    requireAdmin();
    $id = urldecode($m[1]);
    $db = readDb();
    foreach ($db['roadmapNotes'] as &$n) {
        if ($n['id'] === $id) {
            $n['completed'] = empty($n['completed']);
            writeDb($db);
            sendJson(200, ['note' => $n]);
        }
    }
    sendJson(404, ['error' => 'Note not found.']);
}

if ($method === 'DELETE' && preg_match('#^/admin/notes/([^/]+)$#', $route, $m)) {
    requireAdmin();
    $id = urldecode($m[1]);
    $db = readDb();
    $db['roadmapNotes'] = array_values(array_filter($db['roadmapNotes'], static fn($n) => $n['id'] !== $id));
    writeDb($db);
    sendJson(200, ['deleted' => true]);
}

if ($method === 'GET' && $route === '/admin/overview') {
    requireAdmin();
    $db = readDb();
    $pc = $db['paymentConfig'];
    $pc['apiCredentialsConfigured'] = isPayPalApiConfigured();
    sendJson(200, [
        'members' => array_map('sanitizeMember', $db['members']),
        'trialDevices' => array_map(static fn($d) => [
            'deviceFingerprintShort' => substr((string) $d['deviceFingerprintHash'], 0, 12) . '...',
            'ipHashShort' => substr((string) $d['ipHash'], 0, 10) . '...',
            'firstMemberEmail' => $d['firstMemberEmail'],
            'deviceSummary' => $d['deviceSummary'],
            'claimedAt' => $d['claimedAt'],
            'blockedAttempts' => (int) ($d['blockedAttempts'] ?? 0),
            'lastBlockedEmail' => $d['lastBlockedEmail'] ?? null,
            'lastBlockedAt' => $d['lastBlockedAt'] ?? null,
        ], $db['trialDevices']),
        'notifications' => $db['notificationLogs'],
        'passwordResetDispatches' => $db['passwordResetDispatches'],
        'leads' => $db['leads'],
        'securityConfig' => $db['securityConfig'],
        'botAuditStats' => $db['botAuditStats'],
        'paymentConfig' => $pc,
        'payments' => $db['payments'],
        'tiers' => $db['tiers'],
        'demoVehiclesCount' => count(array_filter($db['vehicles'], static fn($v) => !empty($v['isDemo']))),
        'realVehiclesCount' => count(array_filter($db['vehicles'], static fn($v) => empty($v['isDemo']))),
    ]);
}

if ($method === 'PUT' && $route === '/admin/security-settings') {
    requireAdmin();
    $body = readJsonBody();
    $db = readDb();
    foreach (['seoOnlyCrawlers', 'strictSiteGate', 'formAntiBotEnabled', 'aiConciergeEnabled', 'videoProxyEnabled', 'csvAutofeedEnabled', 'showDemoVehicles'] as $k) {
        if (isset($body[$k])) $db['securityConfig'][$k] = (bool) $body[$k];
    }
    $db['securityConfig']['updatedAt'] = gmdate('Y-m-d');
    writeDb($db);
    sendJson(200, ['securityConfig' => $db['securityConfig']]);
}

if ($method === 'GET' && $route === '/admin/leads') {
    requireAdmin();
    $db = readDb();
    sendJson(200, ['leads' => $db['leads']]);
}

if ($method === 'PATCH' && preg_match('#^/admin/leads/([^/]+)$#', $route, $m)) {
    requireAdmin();
    $id = urldecode($m[1]);
    $body = readJsonBody();
    $status = (string) ($body['status'] ?? '');
    if (!in_array($status, ['New', 'Contacted', 'Qualified', 'Closed'], true)) sendJson(400, ['error' => 'Valid lead status is required.']);
    $db = readDb();
    foreach ($db['leads'] as &$l) {
        if ($l['id'] === $id) {
            $l['status'] = $status;
            writeDb($db);
            sendJson(200, ['lead' => $l]);
        }
    }
    sendJson(404, ['error' => 'Lead not found.']);
}

if ($method === 'DELETE' && preg_match('#^/admin/leads/([^/]+)$#', $route, $m)) {
    requireAdmin();
    $id = urldecode($m[1]);
    $db = readDb();
    $db['leads'] = array_values(array_filter($db['leads'], static fn($l) => $l['id'] !== $id));
    writeDb($db);
    sendJson(200, ['deleted' => true]);
}

if ($method === 'PUT' && $route === '/admin/theme') {
    requireAdmin();
    $body = readJsonBody();
    if (!is_array($body['theme'] ?? null)) sendJson(400, ['error' => 'Theme object is required.']);
    $db = readDb();
    $db['themeConfig'] = $body['theme'];
    writeDb($db);
    sendJson(200, ['theme' => $db['themeConfig']]);
}

if ($method === 'GET' && $route === '/admin/blog') {
    requireAdmin();
    $db = readDb();
    sendJson(200, ['posts' => $db['blogPosts']]);
}

if ($method === 'POST' && $route === '/admin/blog') {
    requireAdmin();
    $body = readJsonBody();
    if (empty($body['title']) || empty($body['content'])) sendJson(400, ['error' => 'Blog title and content are required.']);
    $db = readDb();
    $post = [
        'id' => 'blog-' . time(),
        'title' => substr(trim((string) $body['title']), 0, 160),
        'slug' => trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower(trim((string) $body['title']))), '-'),
        'excerpt' => substr(trim((string) ($body['excerpt'] ?? '')), 0, 260) ?: substr(trim((string) $body['content']), 0, 150) . '...',
        'content' => trim((string) $body['content']),
        'coverImage' => trim((string) ($body['coverImage'] ?? '')) ?: '/src/assets/images/hero_showroom_coupe_1795720142971.jpg',
        'category' => trim((string) ($body['category'] ?? 'Automotive Editorial')),
        'author' => DEFAULT_ADMIN_USERNAME,
        'published' => ($body['published'] ?? true) !== false,
        'readTimeMinutes' => max(1, (int) round(str_word_count((string) $body['content']) / 180)),
        'createdAt' => gmdate('Y-m-d'),
        'updatedAt' => gmdate('Y-m-d'),
    ];
    array_unshift($db['blogPosts'], $post);
    writeDb($db);
    sendJson(201, ['post' => $post]);
}

if ($method === 'PUT' && preg_match('#^/admin/blog/([^/]+)$#', $route, $m)) {
    requireAdmin();
    $id = urldecode($m[1]);
    $body = readJsonBody();
    $db = readDb();
    foreach ($db['blogPosts'] as &$p) {
        if ($p['id'] === $id) {
            if (!empty($body['title'])) $p['title'] = trim((string) $body['title']);
            if (isset($body['excerpt'])) $p['excerpt'] = trim((string) $body['excerpt']);
            if (!empty($body['content'])) $p['content'] = trim((string) $body['content']);
            if (!empty($body['coverImage'])) $p['coverImage'] = trim((string) $body['coverImage']);
            if (!empty($body['category'])) $p['category'] = trim((string) $body['category']);
            if (isset($body['published'])) $p['published'] = (bool) $body['published'];
            $p['updatedAt'] = gmdate('Y-m-d');
            writeDb($db);
            sendJson(200, ['post' => $p]);
        }
    }
    sendJson(404, ['error' => 'Blog post not found.']);
}

if ($method === 'DELETE' && preg_match('#^/admin/blog/([^/]+)$#', $route, $m)) {
    requireAdmin();
    $id = urldecode($m[1]);
    $db = readDb();
    $db['blogPosts'] = array_values(array_filter($db['blogPosts'], static fn($p) => $p['id'] !== $id));
    writeDb($db);
    sendJson(200, ['deleted' => true]);
}

sendJson(404, ['error' => 'API endpoint not found: ' . $method . ' ' . $route]);
