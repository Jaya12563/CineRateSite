// public/script.js

// Helper: escape to avoid XSS
function escapeHtml(s) {
  if (!s) return '';
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/* ---------- Auth UI & flows ---------- */

async function fetchMe() {
  try {
    const res = await fetch('/api/me', { credentials: 'include' });
    if (!res.ok) return null;
    const user = await res.json();
    return user;
  } catch (err) {
    console.error('fetchMe error', err);
    return null;
  }
}

function safeById(id) {
  return document.getElementById(id);
}

function renderAuthArea(user) {
  const authArea = safeById('authArea');
  const authForms = safeById('authForms');
  const registerBox = safeById('registerBox');
  const loginBox = safeById('loginBox');
  const reviewSection = safeById('reviewSection');

  if (!authArea) return;

  if (user) {
    authArea.innerHTML = `<span class="user-badge">Hi, <strong>${escapeHtml(user.username)}</strong></span>
                          <div class="center-buttons"><button id="btnLogout" class="btn-ghost">Logout</button></div>`;
    if (authForms) authForms.style.display = 'none';
    if (registerBox) registerBox.style.display = 'none';
    if (loginBox) loginBox.style.display = 'none';
    if (reviewSection) reviewSection.style.display = 'block';

    const btnLogout = safeById('btnLogout');
    if (btnLogout) btnLogout.addEventListener('click', logout);
  } else {
    authArea.innerHTML = `<div class="center-buttons">
                            <button id="showLogin" class="btn-ghost">Login</button>
                            <button id="showRegister" class="btn-ghost">Register</button>
                          </div>`;
    if (authForms) authForms.style.display = 'block';
    if (reviewSection) reviewSection.style.display = 'none';
    if (registerBox) registerBox.style.display = 'none';
    if (loginBox) loginBox.style.display = 'none';

    const showLogin = safeById('showLogin');
    const showRegister = safeById('showRegister');

    if (showLogin) {
      showLogin.addEventListener('click', () => {
        if (loginBox) loginBox.style.display = 'block';
        if (registerBox) registerBox.style.display = 'none';
      });
    }
    if (showRegister) {
      showRegister.addEventListener('click', () => {
        if (registerBox) registerBox.style.display = 'block';
        if (loginBox) loginBox.style.display = 'none';
      });
    }

    const btnRegister = safeById('btnRegister');
    const btnLogin = safeById('btnLogin');
    if (btnRegister) btnRegister.addEventListener('click', register);
    if (btnLogin) btnLogin.addEventListener('click', login);
  }
}

async function register() {
  const usernameEl = safeById('reg_username');
  const emailEl = safeById('reg_email');
  const passwordEl = safeById('reg_password');
  if (!usernameEl || !passwordEl) return alert('Registration fields missing from page');

  const username = usernameEl.value.trim();
  const email = emailEl ? emailEl.value.trim() : '';
  const password = passwordEl.value;

  if (!username || !password) return alert('Username and password required');

  try {
    const res = await fetch('/api/register', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Registration failed');
    alert('Registered and logged in as ' + data.username);
    await init(); // refresh UI
  } catch (err) {
    console.error('register error', err);
    alert('Network error');
  }
}

async function login() {
  const usernameEl = safeById('login_username');
  const passwordEl = safeById('login_password');
  if (!usernameEl || !passwordEl) return alert('Login fields missing from page');

  const username = usernameEl.value.trim();
  const password = passwordEl.value;

  if (!username || !password) return alert('Username and password required');

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Login failed');
    alert('Logged in as ' + data.username);
    await init();
  } catch (err) {
    console.error('login error', err);
    alert('Network error');
  }
}

async function logout() {
  try {
    await fetch('/api/logout', { method: 'POST', credentials: 'include' });
  } catch (err) {
    console.error('logout error', err);
  }
  await init();
}

/* ---------- Reviews ---------- */

async function fetchReviews() {
  try {
    const res = await fetch('/api/reviews', { credentials: 'include' });
    const container = safeById('reviews');
    if (!container) return;

    if (res.status === 401) {
      container.innerHTML = '<p>Please log in to see reviews.</p>';
      return;
    }

    if (!res.ok) {
      container.innerHTML = '<p>Error loading reviews.</p>';
      return;
    }

    const data = await res.json();
    container.innerHTML = '';
    if (!Array.isArray(data) || data.length === 0) {
      container.innerHTML = '<p>No reviews yet.</p>';
      return;
    }

    data.forEach((r) => {
      const div = document.createElement('div');
      div.className = 'review';

      const username = r.username || r.name || 'Anonymous';
      const movieName = r.movie_name ? `"${r.movie_name}"` : '';
      const dateText = r.created_at ? new Date(r.created_at).toLocaleString() : '';

      div.innerHTML = `
        <div class="meta">
          <strong>${escapeHtml(username)}</strong>
          ${movieName ? `reviewed <em class="movie-name">${escapeHtml(movieName)}</em>` : ''}
          • <span class="stars">${'★'.repeat(r.rating || 0)}</span>
          ${dateText ? ' • ' + escapeHtml(dateText) : ''}
        </div>
        <div class="comment">${escapeHtml(r.comment || '')}</div>
      `;

      container.appendChild(div);
    });
  } catch (err) {
    console.error('fetchReviews error', err);
    const container = safeById('reviews');
    if (container) container.innerHTML = '<p>Error loading reviews.</p>';
  }
}

/* ---------- Submit review handler ---------- */

function setupReviewForm() {
  const form = safeById('reviewForm');
  if (!form) return;

  // remove existing listener if any (to avoid double-bind on re-init)
  form.replaceWith(form.cloneNode(true));
  const newForm = safeById('reviewForm');
  if (!newForm) return;

  newForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const ratingEl = safeById('rating');
    const commentEl = safeById('comment');
    const movieEl = safeById('movie_name');

    if (!ratingEl || !movieEl) return alert('Form elements missing');

    const rating = ratingEl.value;
    const comment = commentEl ? commentEl.value.trim() : '';
    const movie_name = movieEl.value.trim();

    if (!movie_name || !rating) return alert('Movie name and rating required');

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ movie_name, rating, comment })
      });
      const data = await res.json();
      if (!res.ok) return alert(data.error || 'Failed to submit (are you logged in?)');
      newForm.reset();
      await fetchReviews();
    } catch (err) {
      console.error('submit review error', err);
      alert('Network error');
    }
  });
}

/* ---------- Init ---------- */

async function init() {
  const user = await fetchMe();
  renderAuthArea(user);

  // Ensure review form handler is set (it will only show when logged in)
  setupReviewForm();

  // Only fetch and show reviews for logged-in users
  if (user) {
    await fetchReviews();
  } else {
    const container = safeById('reviews');
    if (container) container.innerHTML = '<p>Please log in to view reviews.</p>';
  }
}

// start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
