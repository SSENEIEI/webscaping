/**
 * GitHub Profile Scraper — Demo App
 */

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

let DATA = null;

// ========================================
// Language Colors (GitHub style)
// ========================================
const LANG_COLORS = {
    JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572A5', Java: '#b07219',
    'C++': '#f34b7d', C: '#555555', 'C#': '#178600', Go: '#00ADD8', Rust: '#dea584',
    Ruby: '#701516', PHP: '#4F5D95', Swift: '#F05138', Kotlin: '#A97BFF', Dart: '#00B4AB',
    Lua: '#000080', Shell: '#89e051', HTML: '#e34c26', CSS: '#563d7c', Vue: '#41b883',
    Svelte: '#ff3e00', SCSS: '#c6538c', Vim: '#199f4b', Haskell: '#5e5086',
    Elixir: '#6e4a7e', Clojure: '#db5855', Scala: '#c22d40', R: '#198CE7',
    Jupyter: '#F37626', Dockerfile: '#384d54', Makefile: '#427819', Zig: '#ec915c',
};

// ========================================
// Form
// ========================================
$('#searchForm').addEventListener('submit', async e => {
    e.preventDefault();
    const user = $('#usernameInput').value.trim();
    if (!user) { $('#usernameInput').focus(); return; }
    await scrape(user);
});

// Examples
$$('.ex-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        $('#usernameInput').value = btn.dataset.user;
        scrape(btn.dataset.user);
    });
});

// ========================================
// Scrape
// ========================================
async function scrape(username) {
    const btn = $('#searchBtn');
    btn.classList.add('loading');
    btn.disabled = true;
    $('#results').classList.add('hidden');
    $('#errorBox').classList.add('hidden');
    $('#skeleton').classList.remove('hidden');

    try {
        const res = await fetch(`api/github.php?user=${encodeURIComponent(username)}`);
        const data = await res.json();

        $('#skeleton').classList.add('hidden');

        if (!data.success) {
            showError(data.error);
            return;
        }

        DATA = data;
        renderProfile(data);
        renderStats(data);
        renderRepos(data.repositories);
        renderLanguages(data.topLanguages);
        renderRaw(data);

        $('#results').classList.remove('hidden');
        $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });

    } catch (err) {
        $('#skeleton').classList.add('hidden');
        showError('ไม่สามารถเชื่อมต่อได้ — ' + err.message);
    } finally {
        btn.classList.remove('loading');
        btn.disabled = false;
    }
}

// ========================================
// Profile
// ========================================
function renderProfile(data) {
    const p = data.profile;
    $('#avatar').src = p.avatar;
    $('#avatar').alt = p.name || p.username;
    $('#profileName').textContent = p.name || p.username;
    $('#profileUsername').textContent = '@' + p.username;
    $('#profileUsername').href = p.profileUrl;
    $('#profileBio').textContent = p.bio || '';
    $('#profileLink').href = p.profileUrl;

    // Meta tags
    const metas = [];
    if (p.company) metas.push({ icon: 'fa-building', text: p.company });
    if (p.location) metas.push({ icon: 'fa-map-marker-alt', text: p.location });
    if (p.blog) metas.push({ icon: 'fa-link', text: p.blog, link: p.blog.startsWith('http') ? p.blog : 'https://' + p.blog });
    if (p.twitter) metas.push({ icon: 'fa-brands fa-twitter', text: '@' + p.twitter, link: 'https://twitter.com/' + p.twitter });
    if (p.email) metas.push({ icon: 'fa-envelope', text: p.email });
    if (p.hireable) metas.push({ icon: 'fa-briefcase', text: 'Available for hire' });

    const joined = new Date(p.createdAt);
    metas.push({ icon: 'fa-calendar', text: 'เข้าร่วม ' + joined.toLocaleDateString('th-TH', { year: 'numeric', month: 'short' }) });

    $('#profileMeta').innerHTML = metas.map(m =>
        `<span class="meta-tag">
            <i class="fas ${m.icon}"></i>
            ${m.link ? `<a href="${esc(m.link)}" target="_blank" style="color:var(--text-dim);text-decoration:none">${esc(m.text)}</a>` : esc(m.text)}
        </span>`
    ).join('');
}

// ========================================
// Stats
// ========================================
function renderStats(data) {
    const s = data.stats;
    const items = [
        { icon: 'fa-book', color: 'var(--primary-light)', num: formatNum(s.publicRepos), label: 'Repositories' },
        { icon: 'fa-star', color: 'var(--yellow)', num: formatNum(s.totalStars), label: 'Total Stars' },
        { icon: 'fa-users', color: 'var(--accent)', num: formatNum(s.followers), label: 'Followers' },
        { icon: 'fa-user-plus', color: 'var(--green)', num: formatNum(s.following), label: 'Following' },
    ];

    // เพิ่ม contributions ถ้ามี
    if (s.contributions) {
        items.push({ icon: 'fa-fire', color: 'var(--orange)', num: s.contributions, label: 'Contributions' });
    }
    items.push({ icon: 'fa-code-fork', color: 'var(--pink)', num: formatNum(s.totalForks), label: 'Total Forks' });

    $('#statsGrid').innerHTML = items.map(i => `
        <div class="stat-card">
            <div class="stat-icon" style="color:${i.color}"><i class="fas ${i.icon}"></i></div>
            <div class="stat-num">${i.num}</div>
            <div class="stat-label">${i.label}</div>
        </div>
    `).join('');
}

// ========================================
// Repos
// ========================================
function renderRepos(repos) {
    if (!repos || repos.length === 0) {
        $('#reposList').innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:30px">ไม่พบ Repository</p>';
        return;
    }

    $('#reposList').innerHTML = repos.map(r => `
        <div class="repo-card">
            <span class="repo-icon"><i class="fas ${r.isForked ? 'fa-code-fork' : 'fa-book'}"></i></span>
            <div class="repo-body">
                <a href="${esc(r.url)}" target="_blank" class="repo-name">${esc(r.name)}</a>
                ${r.description ? `<p class="repo-desc">${esc(r.description)}</p>` : ''}
                <div class="repo-tags">
                    ${r.language ? `<span class="repo-tag"><span class="lang-dot" style="background:${LANG_COLORS[r.language] || '#888'}"></span> ${esc(r.language)}</span>` : ''}
                    <span class="repo-tag"><i class="fas fa-star"></i> ${formatNum(r.stars)}</span>
                    <span class="repo-tag"><i class="fas fa-code-fork"></i> ${formatNum(r.forks)}</span>
                    <span class="repo-tag"><i class="fas fa-clock"></i> ${timeAgo(r.updatedAt)}</span>
                </div>
            </div>
        </div>
    `).join('');
}

// ========================================
// Languages
// ========================================
function renderLanguages(langs) {
    if (!langs || Object.keys(langs).length === 0) {
        $('#langsContent').innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:30px">ไม่มีข้อมูลภาษา</p>';
        return;
    }

    const total = Object.values(langs).reduce((a, b) => a + b, 0);
    const sorted = Object.entries(langs).sort((a, b) => b[1] - a[1]);

    // Bar
    const barHtml = sorted.map(([lang, count]) => {
        const pct = (count / total * 100);
        const color = LANG_COLORS[lang] || '#888';
        return `<div class="lang-bar-seg" style="width:${pct}%;background:${color}" title="${lang}: ${pct.toFixed(1)}%"></div>`;
    }).join('');

    // List
    const listHtml = sorted.map(([lang, count]) => {
        const pct = (count / total * 100).toFixed(1);
        const color = LANG_COLORS[lang] || '#888';
        return `<div class="lang-item">
            <span class="lang-dot" style="background:${color}"></span>
            <span>${esc(lang)}</span>
            <span class="lang-pct">${pct}%</span>
        </div>`;
    }).join('');

    $('#langsContent').innerHTML = `
        <div class="lang-bar-wrap">
            <div class="lang-bar">${barHtml}</div>
        </div>
        <div class="lang-list">${listHtml}</div>
    `;
}

// ========================================
// Raw JSON
// ========================================
function renderRaw(data) {
    $('#rawJson').textContent = JSON.stringify(data, null, 2);
}

// ========================================
// Tabs
// ========================================
$$('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        $$('.tab-btn').forEach(b => b.classList.remove('active'));
        $$('.tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        $(`#panel-${btn.dataset.tab}`).classList.add('active');
    });
});

// ========================================
// Export
// ========================================
$('#exportJson').addEventListener('click', () => {
    if (!DATA) return;
    download('github_profile.json', JSON.stringify(DATA, null, 2), 'application/json');
    toast('ดาวน์โหลด JSON สำเร็จ');
});

$('#exportCsv').addEventListener('click', () => {
    if (!DATA) return;
    const p = DATA.profile;
    const s = DATA.stats;

    let csv = '\uFEFF'; // BOM for Excel Thai

    // Profile
    csv += 'ประเภท,ข้อมูล\n';
    csv += `Username,"${p.username}"\n`;
    csv += `Name,"${p.name || ''}"\n`;
    csv += `Bio,"${(p.bio || '').replace(/"/g, '""')}"\n`;
    csv += `Avatar,"${p.avatar}"\n`;
    csv += `Company,"${p.company || ''}"\n`;
    csv += `Location,"${p.location || ''}"\n`;
    csv += `Blog,"${p.blog || ''}"\n`;
    csv += `Followers,${s.followers}\n`;
    csv += `Following,${s.following}\n`;
    csv += `Public Repos,${s.publicRepos}\n`;
    csv += `Total Stars,${s.totalStars}\n`;
    csv += `Total Forks,${s.totalForks}\n\n`;

    // Repos
    if (DATA.repositories.length > 0) {
        csv += 'Repository,Description,Language,Stars,Forks,URL\n';
        DATA.repositories.forEach(r => {
            csv += `"${r.name}","${(r.description || '').replace(/"/g, '""')}","${r.language || ''}",${r.stars},${r.forks},"${r.url}"\n`;
        });
    }

    download('github_profile.csv', csv, 'text/csv');
    toast('ดาวน์โหลด CSV สำเร็จ');
});

$('#copyData').addEventListener('click', () => {
    if (!DATA) return;
    navigator.clipboard.writeText(JSON.stringify(DATA, null, 2)).then(() => {
        toast('คัดลอกข้อมูลเรียบร้อย!');
    });
});

// ========================================
// Helpers
// ========================================

function showError(msg) {
    $('#errorBox').classList.remove('hidden');
    $('#errorMsg').textContent = msg;
}

function toast(msg) {
    const t = $('#toast');
    $('#toastMsg').textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.add('hidden'), 3000);
}

function download(name, content, type) {
    const blob = new Blob([content], { type: type + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
}

function esc(s) {
    if (!s) return '';
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}

function formatNum(n) {
    if (n == null) return '0';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toLocaleString();
}

function timeAgo(dateStr) {
    const d = new Date(dateStr);
    const now = new Date();
    const diff = Math.floor((now - d) / 1000);
    if (diff < 60) return 'เมื่อสักครู่';
    if (diff < 3600) return Math.floor(diff / 60) + ' นาทีที่แล้ว';
    if (diff < 86400) return Math.floor(diff / 3600) + ' ชม.ที่แล้ว';
    if (diff < 2592000) return Math.floor(diff / 86400) + ' วันที่แล้ว';
    if (diff < 31536000) return Math.floor(diff / 2592000) + ' เดือนที่แล้ว';
    return Math.floor(diff / 31536000) + ' ปีที่แล้ว';
}

// ========================================
// Init
// ========================================
$('#usernameInput').focus();
