/**
 * app.js — Frontend logic for Grade 12 Educational Platform
 * Handles: Auth, API calls, UI rendering, Dark mode, Ratings
 */

/* ─── Auth Helpers ──────────────────────────────────────── */
const Auth = {
  getToken:    ()    => localStorage.getItem('edu_token'),
  setToken:    (t)   => localStorage.setItem('edu_token', t),
  removeToken: ()    => localStorage.removeItem('edu_token'),
  isLoggedIn:  ()    => !!localStorage.getItem('edu_token'),

  // Build Authorization header
  headers: () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${Auth.getToken()}`
  }),

  // Verify token with server (used on admin page load)
  async verify() {
    if (!Auth.isLoggedIn()) return false;
    try {
      const res = await fetch('/api/verify', {
        headers: { 'Authorization': `Bearer ${Auth.getToken()}` }
      });
      if (!res.ok) { Auth.removeToken(); return false; }
      return true;
    } catch { return false; }
  }
};

/* ─── Toast Notifications ───────────────────────────────── */
const Toast = {
  container: null,

  init() {
    this.container = document.getElementById('toast-container');
    if (!this.container) {
      this.container = document.createElement('div');
      this.container.id = 'toast-container';
      this.container.className = 'toast-container';
      document.body.appendChild(this.container);
    }
  },

  show(message, type = 'info') {
    this.init();
    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span>${icons[type]}</span><span>${message}</span>`;
    this.container.appendChild(toast);
    setTimeout(() => toast.remove(), 3300);
  },

  success: (m) => Toast.show(m, 'success'),
  error:   (m) => Toast.show(m, 'error'),
  info:    (m) => Toast.show(m, 'info')
};

/* ─── Theme Manager ─────────────────────────────────────── */
const Theme = {
  init() {
    const saved = localStorage.getItem('theme') || 'dark';
    this.apply(saved);
    document.querySelectorAll('.theme-toggle').forEach(btn => {
      btn.addEventListener('click', () => this.toggle());
    });
  },

  apply(theme) {
    if (theme === 'light') {
      document.body.classList.add('light-mode');
      document.querySelectorAll('.theme-toggle').forEach(b => b.textContent = '🌙');
    } else {
      document.body.classList.remove('light-mode');
      document.querySelectorAll('.theme-toggle').forEach(b => b.textContent = '☀️');
    }
    localStorage.setItem('theme', theme);
  },

  toggle() {
    const current = localStorage.getItem('theme') || 'dark';
    this.apply(current === 'dark' ? 'light' : 'dark');
  }
};

/* ─── Mobile Nav ────────────────────────────────────────── */
function initMobileNav() {
  const toggle = document.querySelector('.nav-toggle');
  const nav    = document.querySelector('.navbar-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => nav.classList.toggle('open'));
    // Close on outside click
    document.addEventListener('click', (e) => {
      if (!toggle.contains(e.target) && !nav.contains(e.target)) {
        nav.classList.remove('open');
      }
    });
  }
}

/* ─── Active Nav Link ───────────────────────────────────── */
function highlightActiveNav() {
  const page = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.navbar-nav a').forEach(a => {
    const href = a.getAttribute('href');
    if (href === page || (page === '' && href === 'index.html')) {
      a.classList.add('active');
    }
  });
}

/* ─── API Helpers ───────────────────────────────────────── */
const API = {
  async get(url) {
    const res = await fetch(url);
    return res.json();
  },

  async post(url, body, auth = false) {
    const headers = auth ? Auth.headers() : { 'Content-Type': 'application/json' };
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    return res.json();
  },

  async delete(url) {
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${Auth.getToken()}` }
    });
    return res.json();
  },

  async uploadForm(url, formData) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${Auth.getToken()}` },
      body: formData
    });
    return res.json();
  }
};

/* ─── Content Renderers ─────────────────────────────────── */
const typeLabels = {
  summary: { label: 'ملخص', class: 'badge-summary', icon: '📄' },
  tip:     { label: 'نصيحة', class: 'badge-tip',    icon: '💡' },
  method:  { label: 'طريقة دراسة', class: 'badge-method', icon: '🧠' }
};

const catLabels = {
  scientific: { label: 'علمي',  class: 'badge-scientific' },
  literary:   { label: 'أدبي',  class: 'badge-literary' },
  general:    { label: 'عام',   class: 'badge-general' }
};

function renderStars(rating, itemId, interactive = true) {
  let html = '<div class="stars">';
  for (let i = 1; i <= 5; i++) {
    const active = i <= rating ? 'active' : '';
    if (interactive) {
      html += `<span class="${active}" onclick="rateItem(${itemId}, ${i})" title="${i} نجوم">★</span>`;
    } else {
      html += `<span class="${active}">★</span>`;
    }
  }
  html += '</div>';
  return html;
}

function renderCard(item, showAdmin = false) {
  const type = typeLabels[item.type] || typeLabels.summary;
  const cat  = catLabels[item.category] || catLabels.general;
  const hasFile = !!item.file;

  return `
    <div class="card fade-in" data-id="${item.id}">
      <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.85rem;">
        <span class="card-type-badge ${type.class}">${type.icon} ${type.label}</span>
        <span class="card-type-badge ${cat.class}">${cat.label}</span>
      </div>
      <h3 class="card-title">${escapeHtml(item.title)}</h3>
      <p class="card-desc">${escapeHtml(item.description)}</p>
      <div class="card-meta">
        ${renderStars(item.rating, item.id)}
        <span>⬇️ ${item.downloads}</span>
        <span style="margin-right:auto;font-size:0.75rem;">${formatDate(item.uploadedAt)}</span>
      </div>
      <div class="card-footer">
        ${hasFile
          ? `<button class="btn btn-primary btn-sm" onclick="downloadItem(${item.id}, '${item.file}')">
               ⬇️ تحميل
             </button>`
          : `<span style="font-size:0.78rem;color:var(--text-muted);">لا يوجد ملف</span>`
        }
        ${showAdmin
          ? `<button class="btn btn-danger btn-sm" onclick="confirmDelete(${item.id}, '${escapeHtml(item.title)}')">
               🗑️ حذف
             </button>`
          : ''
        }
      </div>
    </div>
  `;
}

/* ─── Download Handler ──────────────────────────────────── */
async function downloadItem(id, filePath) {
  try {
    const res = await API.post(`/api/download/${id}`, {});
    if (res.success && filePath) {
      const a = document.createElement('a');
      a.href = `/${filePath}`;
      a.download = filePath.split('/').pop();
      a.click();
      Toast.success('بدأ التحميل');
      // Update download count in UI
      const countEl = document.querySelector(`[data-id="${id}"] .card-meta span:nth-child(2)`);
      if (countEl) countEl.textContent = `⬇️ ${res.downloads}`;
    }
  } catch { Toast.error('فشل التحميل'); }
}

/* ─── Rating Handler ────────────────────────────────────── */
async function rateItem(id, stars) {
  // Prevent re-rating
  const ratedKey = `rated_${id}`;
  if (localStorage.getItem(ratedKey)) {
    Toast.info('لقد قمت بتقييم هذا المحتوى مسبقاً');
    return;
  }
  try {
    const res = await API.post(`/api/rate/${id}`, { rating: stars });
    if (res.success) {
      localStorage.setItem(ratedKey, '1');
      Toast.success(`شكراً! تم تسجيل تقييمك (${stars} نجوم)`);
      // Update stars in DOM
      const card = document.querySelector(`[data-id="${id}"]`);
      if (card) {
        const starsEl = card.querySelector('.stars');
        if (starsEl) {
          starsEl.querySelectorAll('span').forEach((s, i) => {
            s.className = i < res.rating ? 'active' : '';
          });
        }
      }
    }
  } catch { Toast.error('فشل تسجيل التقييم'); }
}

/* ─── Delete Handler ────────────────────────────────────── */
async function confirmDelete(id, title) {
  if (!confirm(`هل أنت متأكد من حذف "${title}"؟\nلا يمكن التراجع عن هذا الإجراء.`)) return;
  try {
    const res = await API.delete(`/api/delete/${id}`);
    if (res.success) {
      Toast.success('تم حذف المحتوى بنجاح');
      document.querySelector(`[data-id="${id}"]`)?.remove();
      // Refresh admin table if exists
      if (typeof loadAdminContent === 'function') loadAdminContent();
    } else {
      Toast.error(res.error || 'فشل الحذف');
    }
  } catch { Toast.error('خطأ في الاتصال'); }
}

/* ─── Utility ───────────────────────────────────────────── */
function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('ar-OM', { year: 'numeric', month: 'short', day: 'numeric' });
}

/* ─── Init on every page ────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  Theme.init();
  initMobileNav();
  highlightActiveNav();

  // Update navbar: show admin link if logged in
  const adminLinkEl = document.getElementById('admin-nav-link');
  if (adminLinkEl) {
    adminLinkEl.style.display = Auth.isLoggedIn() ? 'inline-flex' : 'none';
  }
});
