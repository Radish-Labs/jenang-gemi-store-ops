<?php
declare(strict_types=1);

/*
 * One sign-in for all Zero Foods Dashboards: the part that each dashboard carries.
 *
 * Executive, Store Ops and the website admin hold the same copy of this file (see docs/STAFF-ACCOUNTS.md).
 * Executive knows the accounts. A dashboard sends the browser there to sign in and gets a pass back: a cookie that
 * Executive has signed, with the person and the moment 90 days after the sign-in. The dashboard can read the pass
 * without asking anybody, so nothing here signs a person out early: no PHP session clean-up, no release, no
 * restart and no pause of Executive. About once a minute it also asks Executive whether the sign-in still counts.
 * Only a clear "no" ends it. No answer changes nothing.
 */
final class JgStaffPass
{
    /** The longest a sign-in lasts. Executive sets the end; a pass that claims more is not accepted. */
    public const LIFE = 90 * 86400;
    private const FLOW_SECONDS = 900;
    private const PAUSE_SECONDS = 20;

    private static array $config = [];
    private static ?array $memory = null;
    private static ?array $state = null;

    /**
     * app      the name under which Executive knows this dashboard
     * service  the address of Executive
     * memory   a file that this dashboard may write; it holds nothing secret and may get lost at any time
     * session  starts the PHP session of this dashboard
     * fresh    seconds for which an answer of Executive counts
     * switch   'off' in the private settings brings the old login back, whatever Executive says
     * ask      only in Executive itself: answers without a request
     */
    public static function configure(array $config): void
    {
        self::$config = $config + ['service' => 'https://admin.jenanggemi.com', 'fresh' => 45, 'switch' => '', 'ask' => null, 'home' => '/', 'door' => '/staff/'];
        self::$memory = null;
        self::$state = null;
    }

    public static function now(): int
    {
        // The clock can only be moved on PHP's own test server.
        $file = PHP_SAPI === 'cli-server' ? (string) getenv('JG_STAFF_TEST_CLOCK') : '';
        return time() + ($file !== '' ? (int) @file_get_contents($file) : 0);
    }

    /* ---- Which login is in use ---- */

    /** 'on': personal accounts. 'old': the login from before. 'unknown': nobody could be asked yet. */
    public static function mode(): string
    {
        if (self::$config['switch'] === 'off' || self::alone()) return 'old';
        $memory = self::memory();
        if (($memory['asked'] ?? 0) + 60 < self::now() || $memory['asked'] > self::now()) {
            $answer = self::ask(['op' => 'status']);
            $memory = self::memory();
            // An Executive from before the accounts answers 404. That is an answer too.
            if ($answer['status'] === 404 && ($memory['mode'] ?? '') !== 'on') self::remember(['mode' => 'old', 'asked' => self::now()]);
        }
        return self::memory()['mode'] ?? 'unknown';
    }

    /* ---- Who is here ---- */

    /**
     * status 'in' with the person, 'out' with a reason, or 'unknown' when there is a pass that cannot be read right now.
     * An 'unknown' never takes the pass away.
     */
    public static function state(): array
    {
        return self::$state ??= self::look();
    }

    public static function person(): ?array
    {
        return self::state()['person'] ?? null;
    }

    private static function look(): array
    {
        if (self::$config['switch'] === 'off') return ['status' => 'out', 'reason' => 'off'];
        $pass = (string) ($_COOKIE[self::cookieName('jg_staff')] ?? '');
        if ($pass === '') return ['status' => 'out', 'reason' => 'none'];
        $claims = self::read($pass);
        if ($claims === null && ((self::memory()['key'] ?? '') === '' || (self::memory()['key_asked'] ?? 0) + 60 < self::now())) {
            // This dashboard forgot the key, or Executive has a new one. Once a minute is enough, so a forged cookie cannot keep us busy.
            self::remember(['key_asked' => self::now()]);
            self::ask(['op' => 'status']);
            if ((self::memory()['key'] ?? '') === '') return ['status' => 'unknown'];
            $claims = self::read($pass);
        }
        if ($claims === null || $claims['app'] !== self::$config['app'] || ($claims['kind'] ?? '') !== 'person') return self::leave('broken');
        if ($claims['exp'] <= self::now()) return self::leave('expired');
        if (isset(self::memory()['ended'][$claims['sid']])) return self::leave('ended');

        (self::$config['session'])();
        $seen = $_SESSION['jg_staff'] ?? null;
        if (!is_array($seen) || ($seen['sid'] ?? '') !== $claims['sid']) $seen = ['sid' => $claims['sid'], 'at' => 0, 'person' => null];
        if ($seen['at'] + self::$config['fresh'] <= self::now() || $seen['at'] > self::now()) {
            $answer = self::ask(['op' => 'check', 'pass' => $pass]);
            $said = $answer['body'];
            if ($answer['status'] === 200 && ($said['sid'] ?? '') === $claims['sid'] && is_bool($said['active'] ?? null)) {
                if (!$said['active']) {
                    // Somebody without this dashboard today may get it tomorrow, with the same sign-in.
                    if (($said['reason'] ?? '') !== 'no-access') self::remember(['ended' => array_slice([$claims['sid'] => $claims['exp']] + array_filter(self::memory()['ended'] ?? [], static fn ($until): bool => $until > self::now()), 0, 400, true)]);
                    unset($_SESSION['jg_staff']);
                    return self::leave((string) ($said['reason'] ?? 'ended'));
                }
                $seen = ['sid' => $claims['sid'], 'at' => self::now(), 'person' => $said['person'] ?? null];
            }
            $_SESSION['jg_staff'] = $seen;
        }
        return ['status' => 'in', 'person' => self::readPerson(is_array($seen['person']) ? $seen['person'] : $claims['person']) + ['sid' => $claims['sid'], 'until' => $claims['exp']]];
    }

    private static function leave(string $reason): array
    {
        self::cookie('jg_staff', '', 1);
        unset($_COOKIE[self::cookieName('jg_staff')]);
        return ['status' => 'out', 'reason' => $reason];
    }

    private static function readPerson(array $person): array
    {
        return [
            'id' => (string) ($person['id'] ?? ''),
            'employee' => (string) ($person['employee'] ?? $person['id'] ?? ''),
            'name' => (string) ($person['name'] ?? ''),
            'master' => ($person['master'] ?? false) === true,
            'admin' => ($person['admin'] ?? false) === true,
            'lead' => ($person['lead'] ?? false) === true,
            'apps' => array_values(array_filter((array) ($person['apps'] ?? []), 'is_string')),
            'access' => array_filter((array) ($person['access'] ?? []), 'is_string'),
        ];
    }

    /** Whether one level is enough where another one is asked for. */
    public static function reaches(string $has, string $need): bool
    {
        $height = ['' => 0, 'allow' => 1, 'read' => 1, 'pack' => 1, 'write' => 2, 'edit' => 3, 'publish' => 3, 'lead' => 3, 'manage' => 4];
        return $has !== '' && isset($height[$has], $height[$need]) && $height[$has] >= $height[$need];
    }

    /** Whether the person who is here may do something in one area. For Masters and Admins, Executive fills in all levels. */
    public static function may(string $area, string $level): bool
    {
        $person = self::person();
        return $person !== null && ($person['master'] || self::reaches($person['access'][$area] ?? '', $level));
    }

    /** What a pass says, if Executive signed it. */
    public static function read(string $pass): ?array
    {
        $key = (string) (self::memory()['key'] ?? '');
        $parts = explode('.', $pass);
        if ($key === '' || count($parts) !== 2 || strlen($pass) > 3000) return null;
        $signature = self::decode($parts[1]);
        if ($signature === '' || openssl_verify('jg-staff.' . $parts[0], $signature, $key, OPENSSL_ALGO_SHA256) !== 1) return null;
        $claims = json_decode(self::decode($parts[0]), true);
        if (!is_array($claims) || !is_string($claims['app'] ?? null) || !is_int($claims['exp'] ?? null)) return null;
        if (($claims['kind'] ?? '') === 'person' && (!is_string($claims['sid'] ?? null) || !is_array($claims['person'] ?? null) || $claims['exp'] > self::now() + self::LIFE + 86400)) return null;
        return $claims;
    }

    /* ---- Signing in and out ---- */

    /** Sends the browser to Executive. Whoever is signed in there comes straight back. */
    public static function begin(string $returnTo): never
    {
        $state = bin2hex(random_bytes(16));
        $verifier = bin2hex(random_bytes(32));
        self::cookie('jg_staff_' . substr($state, 0, 8), self::encode((string) json_encode(['s' => $state, 'v' => $verifier, 'r' => self::local($returnTo)])), self::now() + self::FLOW_SECONDS);
        self::go(self::$config['service'] . '/accounts/sign-in/?' . http_build_query(['app' => self::$config['app'], 'state' => $state, 'challenge' => hash('sha256', $verifier)]));
    }

    /** Executive sent the browser back. Returns only when that did not work, with the reason. */
    public static function finish(): string
    {
        $state = is_string($_GET['state'] ?? null) ? $_GET['state'] : '';
        $code = is_string($_GET['code'] ?? null) ? $_GET['code'] : '';
        $name = 'jg_staff_' . substr($state, 0, 8);
        $flow = json_decode(self::decode((string) ($_COOKIE[self::cookieName($name)] ?? '')), true);
        if (preg_match('/^[a-f0-9]{32}$/D', $state) !== 1 || !is_array($flow) || !hash_equals((string) ($flow['s'] ?? ''), $state)) {
            // An old address in a second tab. Whoever is in already just goes on.
            if (self::state()['status'] === 'in') self::go(self::$config['home']);
            return $_COOKIE === [] ? 'cookies' : 'old';
        }
        self::cookie($name, '', 1);
        $answer = self::ask(['op' => 'exchange', 'code' => $code, 'verifier' => (string) ($flow['v'] ?? '')], true);
        if ($answer['status'] !== 200 || !is_string($answer['body']['pass'] ?? null)) return $answer['status'] === 0 ? 'unreachable' : 'old';
        $claims = self::read($answer['body']['pass']);
        if ($claims === null || $claims['app'] !== self::$config['app']) return 'old';
        (self::$config['session'])();
        session_regenerate_id(true);
        $_SESSION['jg_staff'] = ['sid' => $claims['sid'], 'at' => self::now(), 'person' => $answer['body']['person'] ?? null];
        self::keep($answer['body']['pass'], $claims['exp']);
        if (is_callable(self::$config['arrived'] ?? null)) (self::$config['arrived'])(self::readPerson((array) ($answer['body']['person'] ?? $claims['person'])));
        self::go(self::local((string) ($flow['r'] ?? '')));
    }

    /** Puts a pass into the browser, until the very moment at which the sign-in ends. */
    public static function keep(string $pass, int $until): void
    {
        self::cookie('jg_staff', $pass, $until);
        $_COOKIE[self::cookieName('jg_staff')] = $pass;
        self::$state = null;
    }

    /** Ends this sign-in, on every dashboard in this browser. */
    public static function end(): void
    {
        $pass = (string) ($_COOKIE[self::cookieName('jg_staff')] ?? '');
        if ($pass !== '' && self::read($pass) !== null) self::ask(['op' => 'end', 'pass' => $pass], true);
        self::leave('ended');
        self::$state = null;
    }

    public static function signOutAddress(): string
    {
        return self::$config['service'] . '/logout/?' . http_build_query(['app' => self::$config['app']]);
    }

    /** Nobody can say right now whether the pass is good. The pass stays, and the page tries again by itself. */
    public static function wait(string $text = 'You are still signed in. This page tries again by itself.'): never
    {
        http_response_code(503);
        header('Cache-Control: no-store');
        header('Retry-After: 5');
        if (str_contains((string) ($_SERVER['REQUEST_URI'] ?? ''), '/api/') || str_contains(strtolower((string) ($_SERVER['HTTP_ACCEPT'] ?? '')), 'application/json')) {
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode(['ok' => false, 'error' => 'Your sign-in cannot be checked right now. Try again in a moment.']);
            exit;
        }
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="5"><title>One moment</title>'
            . '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0b;color:#ededed;font:15px/1.5 Geist,Inter,system-ui,sans-serif}main{max-width:320px;padding:24px;text-align:center}h1{font-size:19px;letter-spacing:-.02em;margin:0 0 6px}p{margin:0;color:#a8a8a8}</style></head>'
            . '<body><main><h1>One moment</h1><p>' . $text . '</p></main></body></html>';
        exit;
    }

    /** Asks somebody for the own password once more before a sensitive step. 'yes', 'no', 'wait' or 'unreachable'. */
    public static function confirm(string $passcode): string
    {
        $answer = self::ask(['op' => 'confirm', 'pass' => (string) ($_COOKIE[self::cookieName('jg_staff')] ?? ''), 'passcode' => $passcode], true);
        if ($answer['status'] !== 200 || !is_string($answer['body']['confirmed'] ?? null)) return 'unreachable';
        return $answer['body']['confirmed'];
    }

    /**
     * For an address that another server calls: how far the pass that came with the request reaches in one area.
     * 'manage' for Executive itself, Masters and Admins, the person's level for everybody else, '' for nobody.
     */
    public static function caller(string $pass, string $area): string
    {
        $claims = $pass === '' ? null : self::read($pass);
        if ($claims === null && $pass !== '' && self::ask(['op' => 'status'])['status'] === 200) $claims = self::read($pass);
        if ($claims === null || $claims['app'] !== self::$config['app'] || $claims['exp'] <= self::now()) return '';
        if (($claims['kind'] ?? '') === 'machine') return 'manage';
        if (($claims['kind'] ?? '') !== 'person' || isset(self::memory()['ended'][$claims['sid']])) return '';
        $level = static fn (array $person): string => $person['master'] || $person['admin'] ? 'manage' : ($person['access'][$area] ?? '');
        $seen = self::memory()['callers'][$claims['sid']] ?? null;
        if (!is_array($seen) || $seen[0] + self::$config['fresh'] <= self::now() || $seen[0] > self::now()) {
            $answer = self::ask(['op' => 'check', 'pass' => $pass]);
            // The same rule as for a page: only a clear "no" ends it.
            if ($answer['status'] === 200 && is_bool($answer['body']['active'] ?? null)) {
                $seen = [self::now(), $answer['body']['active'] ? $level(self::readPerson((array) ($answer['body']['person'] ?? []))) : ''];
                self::remember(['callers' => array_slice([$claims['sid'] => $seen] + (self::memory()['callers'] ?? []), 0, 100, true)]);
            } else {
                $seen ??= [0, $level(self::readPerson($claims['person']))];
            }
        }
        return (string) $seen[1];
    }

    /* ---- Talking to Executive ---- */

    /** @return array{status:int,body:array} status 0 means that there was no usable answer */
    private static function ask(array $fields, bool $now = false): array
    {
        $none = ['status' => 0, 'body' => []];
        if (self::alone()) return $none;
        // After a failed try the next ones do not wait for a time-out again. A person who presses a button does.
        if (!$now && (self::memory()['pause'] ?? 0) > self::now()) return $none;
        $fields += ['app' => self::$config['app']];
        if (is_callable(self::$config['ask'])) {
            try {
                $answer = (self::$config['ask'])($fields);
            } catch (Throwable $error) {
                error_log('Staff accounts could not be read: ' . $error->getMessage());
                $answer = $none;
            }
        } else {
            $answer = self::request($fields);
        }
        if ($answer['status'] === 200 && is_string($answer['body']['mode'] ?? null)) {
            $news = ['mode' => $answer['body']['mode'] === 'on' ? 'on' : 'old', 'asked' => self::now(), 'pause' => 0];
            if (is_string($answer['body']['key'] ?? null) && $answer['body']['key'] !== '') $news['key'] = $answer['body']['key'];
            // Saves the disk: the time alone is written once in 20 seconds.
            $memory = self::memory();
            if (array_diff_assoc(array_diff_key($news, ['asked' => 1]), array_diff_key($memory, ['asked' => 1, 'ended' => 1, 'callers' => 1])) !== [] || ($memory['asked'] ?? 0) + 20 < self::now()) self::remember($news);
        } elseif ($answer['status'] === 0) {
            self::remember(['pause' => self::now() + self::PAUSE_SECONDS]);
        }
        return $answer;
    }

    /** On the command line nobody signs in. A test or a scheduled job never asks the live accounts. */
    private static function alone(): bool
    {
        return PHP_SAPI === 'cli' && !is_callable(self::$config['ask']);
    }

    private static function request(array $fields): array
    {
        $url = self::$config['service'] . '/api/staff-login/';
        $body = (string) json_encode($fields, JSON_UNESCAPED_SLASHES);
        $headers = ['Content-Type: application/json', 'Accept: application/json'];
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT => 3, CURLOPT_TIMEOUT => 6, CURLOPT_FOLLOWLOCATION => false,
            ]);
            $text = curl_exec($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        } else {
            $text = @file_get_contents($url, false, stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $body, 'timeout' => 6, 'ignore_errors' => true, 'follow_location' => 0]]));
            $status = preg_match('/\s(\d{3})(?:\s|$)/', (string) ($http_response_header[0] ?? ''), $m) === 1 ? (int) $m[1] : 0;
        }
        $answer = is_string($text) ? json_decode($text, true) : null;
        // An error page, a maintenance page or half an answer is no answer.
        if ($status === 404) return ['status' => 404, 'body' => is_array($answer) ? $answer : []];
        if (!is_array($answer) || ($answer['staff'] ?? null) !== 1 || !in_array($status, [200, 400, 403], true)) return ['status' => 0, 'body' => []];
        return ['status' => $status, 'body' => $answer];
    }

    /* ---- What this dashboard remembers between requests ---- */

    private static function memory(): array
    {
        if (self::$memory !== null) return self::$memory;
        $text = (string) @file_get_contents(self::$config['memory']);
        $value = json_decode(substr($text, (int) strpos($text, "\n") + 1), true);
        return self::$memory = is_array($value) ? $value : [];
    }

    public static function memoryKeyIs(string $key): bool
    {
        return (self::memory()['key'] ?? '') === $key;
    }

    public static function remember(array $news): void
    {
        self::$memory = null;
        self::$memory = $news + self::memory();
        $file = self::$config['memory'];
        if (!is_dir(dirname($file))) @mkdir(dirname($file), 0755, true);
        $part = $file . '.' . bin2hex(random_bytes(4));
        if (@file_put_contents($part, "<?php exit; ?>\n" . json_encode(self::$memory, JSON_UNESCAPED_SLASHES)) !== false) {
            if (!@rename($part, $file)) @unlink($part);
            if (function_exists('opcache_invalidate')) @opcache_invalidate($file, true);
        }
    }

    /* ---- Small things ---- */

    public static function secure(): bool
    {
        return (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off')
            || strtolower(trim(explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0])) === 'https';
    }

    /** With __Host- no other address under the same domain can plant or read the cookie. */
    public static function cookieName(string $name): string
    {
        return (self::secure() ? '__Host-' : '') . $name;
    }

    public static function cookie(string $name, string $value, int $until): void
    {
        if (headers_sent()) return;
        // Browsers count from their own clock, so the test clock must not leak into the cookie.
        $expires = $until <= 1 ? 1 : $until - self::now() + time();
        setcookie(self::cookieName($name), $value, ['expires' => $expires, 'path' => '/', 'secure' => self::secure(), 'httponly' => true, 'samesite' => 'Lax']);
    }

    /** Only a path on this dashboard, never another address. */
    public static function local(string $path): string
    {
        $ok = str_starts_with($path, '/') && !str_starts_with($path, '//') && !str_contains($path, '\\') && preg_match('/[\x00-\x20\x7f]/', $path) !== 1
            && strlen($path) <= 1500 && !str_starts_with($path, self::$config['door']) && !str_contains($path, '/logout');
        return $ok ? $path : self::$config['home'];
    }

    public static function go(string $address): never
    {
        header('Cache-Control: no-store');
        header('Referrer-Policy: same-origin');
        header('Location: ' . $address, true, 303);
        exit;
    }

    public static function encode(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }

    public static function decode(string $text): string
    {
        return (string) base64_decode(strtr($text, '-_', '+/'), true);
    }
}
