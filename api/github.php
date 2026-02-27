<?php
/**
 * GitHub Profile Scraper API
 * ดึงข้อมูลโปรไฟล์ GitHub — ใช้ GitHub Public API + HTML Scraping
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');

$username = trim($_GET['user'] ?? $_POST['user'] ?? '');

if (empty($username)) {
    die(json_encode(['success' => false, 'error' => 'กรุณาระบุ GitHub Username']));
}

// ลบ @ หรือ URL ออก เหลือแค่ username
$username = preg_replace('/^https?:\/\/(www\.)?github\.com\//i', '', $username);
$username = preg_replace('/^@/', '', $username);
$username = preg_replace('/\/.*$/', '', $username);
$username = trim($username);

if (!preg_match('/^[a-zA-Z0-9]([a-zA-Z0-9\-]*[a-zA-Z0-9])?$/', $username)) {
    die(json_encode(['success' => false, 'error' => 'Username ไม่ถูกต้อง (ใช้ได้เฉพาะ a-z, 0-9, -)']));
}

$startTime = microtime(true);

// ========================================
// GitHub Token (เพิ่ม rate limit จาก 60 → 5,000 req/hr)
// ตั้งค่าผ่าน Environment Variable: GITHUB_TOKEN
// ========================================
$githubToken = getenv('GITHUB_TOKEN') ?: '';

// ========================================
// 1) ดึงข้อมูลจาก GitHub API
// ========================================
function githubAPI($endpoint) {
    global $githubToken;
    
    $headers = [
        'Accept: application/vnd.github.v3+json',
        'X-GitHub-Api-Version: 2022-11-28',
    ];
    
    // ถ้ามี Token → ใส่ Authorization header (5,000 req/hr แทน 60)
    if (!empty($githubToken)) {
        $headers[] = 'Authorization: Bearer ' . $githubToken;
    }
    
    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL => "https://api.github.com" . $endpoint,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_USERAGENT => 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        CURLOPT_HTTPHEADER => $headers,
    ]);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $remaining = curl_getinfo($ch, CURLINFO_HEADER_SIZE); // for debug
    curl_close($ch);
    return ['data' => json_decode($response, true), 'code' => $httpCode];
}

// ========================================
// 2) ดึง HTML จาก GitHub Profile (เพิ่มเติม)
// ========================================
function scrapeGitHubHTML($username) {
    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL => "https://github.com/{$username}",
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        CURLOPT_HTTPHEADER => [
            'Accept: text/html,application/xhtml+xml',
            'Accept-Language: en-US,en;q=0.9',
            'Sec-Fetch-Dest: document',
            'Sec-Fetch-Mode: navigate',
        ],
    ]);
    $html = curl_exec($ch);
    curl_close($ch);
    return $html;
}

// ดึง Profile
$profileResult = githubAPI("/users/{$username}");

if ($profileResult['code'] === 404) {
    die(json_encode(['success' => false, 'error' => "ไม่พบผู้ใช้ \"{$username}\" บน GitHub"]));
}

if ($profileResult['code'] === 403) {
    die(json_encode(['success' => false, 'error' => 'GitHub API ถูกจำกัด (Rate Limit) — ลองอีกครั้งใน 1 นาที']));
}

if ($profileResult['code'] !== 200) {
    die(json_encode(['success' => false, 'error' => 'ไม่สามารถเชื่อมต่อ GitHub ได้ (HTTP ' . $profileResult['code'] . ')']));
}

$profile = $profileResult['data'];

// ดึง Repos (เรียง stars มากสุด)
$reposResult = githubAPI("/users/{$username}/repos?sort=stars&direction=desc&per_page=30");
$repos = ($reposResult['code'] === 200) ? $reposResult['data'] : [];

// ดึง HTML เพิ่มเติม (contribution, pinned repos, etc.)
$extra = [];
$html = scrapeGitHubHTML($username);
if ($html) {
    libxml_use_internal_errors(true);
    $dom = new DOMDocument();
    $dom->loadHTML('<?xml encoding="utf-8" ?>' . $html);
    libxml_clear_errors();
    $xpath = new DOMXPath($dom);

    // Contribution count (ปีนี้)
    $contribElements = $xpath->query("//h2[contains(@class, 'f4') and contains(., 'contributions')]");
    if ($contribElements->length > 0) {
        $contribText = trim($contribElements->item(0)->textContent);
        preg_match('/([\d,]+)\s+contribution/i', $contribText, $m);
        $extra['contributions'] = $m[1] ?? null;
    }

    // Pinned Repos
    $pinnedNodes = $xpath->query("//div[contains(@class, 'pinned-item-list-item')]//a[contains(@class, 'text-bold')]");
    $pinned = [];
    foreach ($pinnedNodes as $node) {
        $name = trim($node->textContent);
        if (!empty($name)) $pinned[] = $name;
    }
    if (!empty($pinned)) $extra['pinnedRepos'] = $pinned;

    // README/Bio from profile (อาจยาวกว่า API)
    $readmeNode = $xpath->query("//article[contains(@class, 'markdown-body')]");
    if ($readmeNode->length > 0) {
        $readme = trim($readmeNode->item(0)->textContent);
        if (mb_strlen($readme) > 10) {
            $extra['profileReadme'] = mb_substr($readme, 0, 1000);
        }
    }

    // Status (emoji + text)
    $statusNode = $xpath->query("//div[contains(@class, 'user-status')]");
    if ($statusNode->length > 0) {
        $extra['status'] = trim($statusNode->item(0)->textContent);
    }
}

// ========================================
// 3) สร้าง Response
// ========================================

// จัดรูป repositories
$repoData = array_map(function ($r) {
    return [
        'name' => $r['name'],
        'fullName' => $r['full_name'],
        'description' => $r['description'],
        'url' => $r['html_url'],
        'language' => $r['language'],
        'stars' => $r['stargazers_count'],
        'forks' => $r['forks_count'],
        'watchers' => $r['watchers_count'],
        'isForked' => $r['fork'],
        'createdAt' => $r['created_at'],
        'updatedAt' => $r['updated_at'],
        'homepage' => $r['homepage'],
        'topics' => $r['topics'] ?? [],
    ];
}, $repos);

// คำนวณ stats
$totalStars = array_sum(array_column($repos, 'stargazers_count'));
$totalForks = array_sum(array_column($repos, 'forks_count'));
$languages = array_filter(array_column($repos, 'language'));
$langCount = array_count_values($languages);
arsort($langCount);

$output = [
    'success' => true,
    'scrapedAt' => date('Y-m-d H:i:s'),
    'duration' => round((microtime(true) - $startTime) * 1000) . 'ms',
    'profile' => [
        'username' => $profile['login'],
        'name' => $profile['name'],
        'avatar' => $profile['avatar_url'],
        'bio' => $profile['bio'],
        'company' => $profile['company'],
        'location' => $profile['location'],
        'email' => $profile['email'],
        'blog' => $profile['blog'],
        'twitter' => $profile['twitter_username'],
        'profileUrl' => $profile['html_url'],
        'type' => $profile['type'], // User or Organization
        'hireable' => $profile['hireable'],
        'createdAt' => $profile['created_at'],
    ],
    'stats' => [
        'publicRepos' => $profile['public_repos'],
        'publicGists' => $profile['public_gists'],
        'followers' => $profile['followers'],
        'following' => $profile['following'],
        'totalStars' => $totalStars,
        'totalForks' => $totalForks,
        'contributions' => $extra['contributions'] ?? null,
    ],
    'topLanguages' => $langCount,
    'repositories' => $repoData,
    'extra' => [
        'pinnedRepos' => $extra['pinnedRepos'] ?? [],
        'profileReadme' => $extra['profileReadme'] ?? null,
        'status' => $extra['status'] ?? null,
    ],
];

echo json_encode($output, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
