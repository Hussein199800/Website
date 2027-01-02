// يحدّث projects.json من المستودعات:
// - التطبيقات (لها "repo"): رقم الإصدار، و«شو الجديد» من ملاحظات الإصدار، وتفعيل زر التحميل
//   إذا وُجد ملف الـ APK ("apk" باسم ثابت، أو "apkPattern" تعبير نمطي لاسم يتغيّر مع كل إصدار).
// - النسخة التجريبية لتطبيق لم يصدر بعد ("betaDir" + "betaPattern"): أحدث APK داخل مجلد في المستودع.
// - المواقع (لها "repo"): تاريخ آخر تحديث من آخر commit.
// الاستخدام: GITHUB_TOKEN=... node scripts/sync-releases.mjs
import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../projects.json', import.meta.url);
const MAX_ITEMS = 4;
const token = process.env.GITHUB_TOKEN;

async function api(path) {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'portfolio-sync',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

const latestRelease = (repo) => api(`repos/${repo}/releases/latest`);

// "branch" للموقع الذي ينشر من فرع غير الفرع الافتراضي للمستودع
async function lastCommitDate(repo, branch) {
  const commits = await api(`repos/${repo}/commits?per_page=1${branch ? `&sha=${encodeURIComponent(branch)}` : ''}`);
  return commits && commits[0] ? commits[0].commit.committer.date : null;
}

const MAX_LEN = 140;

// نقطة طويلة تُختصر عند أول نهاية جملة حتى تبقى البطاقة مقروءة
function shorten(text) {
  if (text.length <= MAX_LEN) return text;
  const cut = text.slice(0, MAX_LEN).search(/[.،؛](?=[^.،؛]*$)/);
  return (cut > 40 ? text.slice(0, cut) : text.slice(0, MAX_LEN)).trim() + '…';
}

export function bullets(body) {
  return (body || '')
    .split('\n')
    // النقاط الرئيسية فقط: النقاط الفرعية المزاحة تفاصيل لا تلزم البطاقة
    .filter((l) => /^[•\-*]\s+/.test(l))
    // ملاحظات GitHub التلقائية («… by @user in https://…») ليست وصفاً للمستخدم
    .filter((l) => !/https?:\/\/|\sby\s@/.test(l))
    .map((l) => l.replace(/^[•\-*]\s+/, '').replace(/\*\*/g, '').trim())
    // الإصلاحات والتغييرات التقنية لا تهم الزائر
    .filter((l) => l && !/^(إصلاح|fix|chore|ci|فحص GitHub)/i.test(l))
    .map((l) => shorten(l.replace(/[:：]$/, '')))
    .slice(0, MAX_ITEMS);
}

export function apply(project, release) {
  const p = { ...project };
  if (!release) {
    p.available = false;
    return p;
  }
  p.version = String(release.tag_name || '').replace(/^v/i, '') || p.version;
  if (release.published_at) p.updated = release.published_at.slice(0, 10);
  const assets = release.assets || [];
  const fixed = p.apk && assets.find((a) => a.name === p.apk);
  const pattern = p.apkPattern && new RegExp(p.apkPattern);
  const matched = !fixed && pattern && assets.find((a) => pattern.test(a.name));
  if (fixed) {
    delete p.available;
    p.url = `https://github.com/${p.repo}/releases/latest/download/${p.apk}`;
  } else if (matched) {
    delete p.available;
    p.url = matched.browser_download_url;
  }
  // أول إصدار فيه ملف APK ينقل التطبيق من «قيد التطوير» إلى التطبيقات الجاهزة
  if (fixed || matched) {
    if (p.status === 'dev') {
      delete p.status;
      if (typeof p.whatsNew === 'string' && /قيد التطوير/.test(p.whatsNew)) p.whatsNew = [];
    }
  } else {
    p.available = false;
  }
  // «شو الجديد» المكتوب يدوياً لإصدار معيّن يبقى حتى ينزل إصدار أحدث منه
  const pinned = p.whatsNewFor && p.whatsNewFor === p.version;
  const items = bullets(release.body);
  if (!pinned && items.length) {
    p.whatsNew = items;
    delete p.whatsNewFor;
  }
  return p;
}

// أحدث نسخة تجريبية بين ملفات المجلد، بمقارنة الأرقام (1.10 أحدث من 1.9)
export function pickBeta(project, files) {
  const pattern = new RegExp(project.betaPattern);
  const names = (files || []).map((f) => f.name).filter((n) => pattern.test(n));
  if (!names.length) return null;
  const name = names.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
  const version = (name.match(/\d+(?:\.\d+)+(?:-[a-z]+\d*)?/i) || [''])[0];
  return { version, url: `https://github.com/${project.repo}/raw/HEAD/${project.betaDir}/${name}` };
}

// تبقى النسخة التجريبية ما دام التطبيق غير مكتمل، وتُحذف مع أول إصدار
export function applyBeta(project, files) {
  const p = { ...project };
  if (p.status !== 'dev') {
    for (const k of ['beta', 'betaDir', 'betaPattern', 'note']) delete p[k];
    return p;
  }
  const beta = pickBeta(p, files);
  if (!beta) { delete p.beta; return p; }
  p.beta = beta;
  p.version = beta.version.replace(/-.*/, '') || p.version;
  return p;
}

async function main() {
  const raw = await readFile(FILE, 'utf8');
  const data = JSON.parse(raw);
  let failed = 0;
  for (let i = 0; i < data.projects.length; i++) {
    const p = data.projects[i];
    if (!p.repo) continue;
    try {
      if (p.type === 'app') {
        data.projects[i] = apply(p, await latestRelease(p.repo));
        if (p.betaDir) {
          data.projects[i] = applyBeta(data.projects[i], await api(`repos/${p.repo}/contents/${p.betaDir}`));
        }
        console.log(`${p.id}: v${data.projects[i].version}${data.projects[i].available === false ? ' (غير متاح)' : ''}`);
      } else {
        const date = await lastCommitDate(p.repo, p.branch);
        if (date) data.projects[i] = { ...p, updated: date.slice(0, 10) };
        console.log(`${p.id}: آخر تحديث ${data.projects[i].updated || '؟'}`);
      }
    } catch (e) {
      failed++;
      console.error(`${p.id}: ${e.message} — تُرك كما هو`);
    }
  }
  const out = JSON.stringify(data, null, 2) + '\n';
  if (out !== raw) {
    await writeFile(FILE, out);
    console.log('projects.json تحدّث');
  } else {
    console.log('لا تغييرات');
  }
  if (failed === data.projects.filter((p) => p.repo).length && failed > 0) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
