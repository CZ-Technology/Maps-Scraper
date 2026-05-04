class AuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    if (Error.captureStackTrace) Error.captureStackTrace(this, AuthError);
  }
}

function supabaseHeaders(extra = {}) {
  const { anonKey } = window.supabaseConfig;
  return { 'Content-Type': 'application/json', 'apikey': anonKey, ...extra };
}

async function signInWithEmail(email, password) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    const code = data.error_code || data.error || 'UNKNOWN';
    const msg = data.msg || data.error_description || 'Sign in failed';
    throw new AuthError(code, msg);
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    email: data.user.email,
    userId: data.user.id,
    emailConfirmed: !!data.user.email_confirmed_at,
  };
}

async function signUpWithEmail(email, password) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    const code = data.error_code || data.error || 'UNKNOWN';
    const msg = data.msg || data.error_description || 'Sign up failed';
    throw new AuthError(code, msg);
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    email: data.user.email,
    userId: data.user.id,
    emailConfirmed: !!data.user.email_confirmed_at,
  };
}

async function signInWithGoogle() {
  const { url } = window.supabaseConfig;
  const redirectTo = chrome.identity.getRedirectURL();
  const authUrl = `${url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}&flow_type=implicit`;

  return new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (callbackUrl) => {
      if (chrome.runtime.lastError) {
        const msg = chrome.runtime.lastError.message || '';
        return reject(new AuthError(
          'GOOGLE_AUTH_ERROR',
          msg.includes('cancel') ? 'Sign in was canceled.' : msg
        ));
      }
      if (!callbackUrl) return reject(new AuthError('NO_CALLBACK', 'No callback URL received'));

      try {
        const hash = new URL(callbackUrl).hash.slice(1);
        const params = new URLSearchParams(hash);
        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');
        const expiresIn = parseInt(params.get('expires_in') || '3600', 10);
        if (!accessToken) return reject(new AuthError('NO_TOKEN', 'No access token in callback'));

        const payload = JSON.parse(atob(accessToken.split('.')[1]));
        resolve({
          accessToken,
          refreshToken,
          expiresIn,
          email: payload.email,
          userId: payload.sub,
          emailConfirmed: true,
        });
      } catch (e) {
        reject(new AuthError('PARSE_ERROR', 'Failed to parse OAuth callback'));
      }
    });
  });
}

async function getUser(accessToken) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: supabaseHeaders({ 'Authorization': `Bearer ${accessToken}` }),
  });
  const data = await res.json();
  if (!res.ok) throw new AuthError('GET_USER_FAILED', data.msg || 'Failed to get user');
  return data;
}

async function isEmailVerified(accessToken) {
  const user = await getUser(accessToken);
  return !!user.email_confirmed_at;
}

async function resendVerificationEmail(email) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/resend`, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify({ type: 'signup', email }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new AuthError('RESEND_FAILED', data.msg || 'Failed to resend verification email');
  }
}

async function sendPasswordReset(email) {
  const { url } = window.supabaseConfig;
  const res = await fetch(`${url}/auth/v1/recover`, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new AuthError('RESET_FAILED', data.msg || 'Failed to send password reset email');
  }
}

async function updateLastLogin(accessToken) {
  const user = await getUser(accessToken);
  const { url, anonKey } = window.supabaseConfig;
  await fetch(`${url}/rest/v1/profiles?id=eq.${user.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'apikey': anonKey,
      'Authorization': `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ last_login: new Date().toISOString() }),
  });
}

// ─── UI helpers ────────────────────────────────────────────────────────────────

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function setLoading(btn, loading) {
  if (loading) { btn.classList.add('loading'); btn.disabled = true; }
  else { btn.classList.remove('loading'); btn.disabled = false; }
}

function setFieldError(fieldId, message) {
  const el = document.getElementById(fieldId);
  if (el) {
    el.textContent = message;
    const inputId = fieldId.replace('Error', '');
    const input = document.getElementById(inputId);
    if (input) input.classList.add('error');
  }
}

function setFormError(errorId, message) {
  const el = document.getElementById(errorId);
  if (el) el.textContent = message;
}

function clearErrors() {
  document.querySelectorAll('.error-message, .field-error').forEach(el => { el.textContent = ''; });
  document.querySelectorAll('input.error').forEach(el => { el.classList.remove('error'); });
}

function clearResetMessages() {
  const err = document.getElementById('resetError');
  const ok = document.getElementById('resetSuccess');
  if (err) err.textContent = '';
  if (ok) ok.textContent = '';
}

// ─── Token storage ──────────────────────────────────────────────────────────────

function storeSession(tokens) {
  return new Promise(resolve => {
    chrome.storage.local.set({
      isAuthenticated: true,
      userEmail: tokens.email,
      userId: tokens.userId,
      refreshToken: tokens.refreshToken,
    }, () => {
      chrome.storage.session.set({
        accessToken: tokens.accessToken,
        tokenExpiry: Date.now() + (tokens.expiresIn || 3600) * 1000,
      }, resolve);
    });
  });
}

function storePendingVerification(tokens) {
  return new Promise(resolve => {
    chrome.storage.local.set({
      pendingVerification: true,
      pendingUserEmail: tokens.email,
      pendingUserId: tokens.userId,
    }, () => {
      chrome.storage.session.set({
        pendingAccessToken: tokens.accessToken,
        pendingRefreshToken: tokens.refreshToken,
      }, resolve);
    });
  });
}

// ─── UI transitions ─────────────────────────────────────────────────────────────

function showVerificationPending(email) {
  document.getElementById('signInForm')?.classList.remove('active');
  document.getElementById('signUpForm')?.classList.remove('active');
  const pending = document.getElementById('verificationPending');
  if (pending) pending.classList.add('active');
  const emailEl = document.getElementById('verificationEmail');
  if (emailEl) emailEl.textContent = email;
  clearVerificationMessages();
}

function clearVerificationMessages() {
  const err = document.getElementById('verificationError');
  const ok = document.getElementById('verificationSuccess');
  if (err) err.textContent = '';
  if (ok) ok.textContent = '';
}

function onAuthSuccess() {
  chrome.runtime.sendMessage({ type: 'AUTH_SUCCESS' });
}

// ─── DOMContentLoaded ────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', function () {
  if (!window.supabaseConfig || !window.supabaseConfig.url || window.supabaseConfig.url.includes('YOUR_PROJECT')) {
    setFormError('signInError', 'Supabase is not configured. Set your project URL and anon key in supabase-config.js.');
    console.error('Supabase config missing or unconfigured');
    return;
  }

  // Remember email
  const signInEmailEl = document.getElementById('signInEmail');
  const rememberEmailEl = document.getElementById('rememberEmail');
  const remembered = localStorage.getItem('smartscraper_remembered_email');
  if (remembered && signInEmailEl) { signInEmailEl.value = remembered; if (rememberEmailEl) rememberEmailEl.checked = true; }

  // Form references
  const signInForm = document.getElementById('signInForm');
  const signUpForm = document.getElementById('signUpForm');
  const resetForm = document.getElementById('passwordResetForm');

  // Nav links
  document.getElementById('showSignUp')?.addEventListener('click', e => {
    e.preventDefault(); signInForm?.classList.remove('active'); signUpForm?.classList.add('active'); clearErrors();
  });
  document.getElementById('showSignIn')?.addEventListener('click', e => {
    e.preventDefault(); signUpForm?.classList.remove('active'); signInForm?.classList.add('active'); clearErrors();
  });
  document.getElementById('showForgotPassword')?.addEventListener('click', e => {
    e.preventDefault(); signInForm?.classList.remove('active'); resetForm?.classList.add('active'); clearErrors(); clearResetMessages();
  });
  document.getElementById('backToSignInFromReset')?.addEventListener('click', e => {
    e.preventDefault(); resetForm?.classList.remove('active'); signInForm?.classList.add('active'); clearErrors(); clearResetMessages();
  });

  // Password toggles
  document.querySelectorAll('.password-toggle').forEach(btn => {
    btn.addEventListener('click', function () {
      const input = document.getElementById(this.getAttribute('data-target'));
      const icon = this.querySelector('.material-symbols-outlined');
      if (!input) return;
      if (input.type === 'password') {
        input.type = 'text'; icon.textContent = 'visibility_off'; this.setAttribute('aria-label', 'Hide password');
      } else {
        input.type = 'password'; icon.textContent = 'visibility'; this.setAttribute('aria-label', 'Show password');
      }
    });
  });

  // ─── Google sign in ───────────────────────────────────────────────────────────

  async function handleGoogleSignIn(btn, errorId) {
    clearErrors();
    setLoading(btn, true);
    try {
      const tokens = await signInWithGoogle();
      await updateLastLogin(tokens.accessToken);
      await storeSession(tokens);
      onAuthSuccess();
    } catch (err) {
      console.error('Google sign in error:', err);
      setLoading(btn, false);
      setFormError(errorId, err.message || 'Failed to sign in with Google. Please try again.');
    }
  }

  document.getElementById('googleSignInButton')?.addEventListener('click', function () {
    handleGoogleSignIn(this, 'signInError');
  });
  document.getElementById('googleSignUpButton')?.addEventListener('click', function () {
    handleGoogleSignIn(this, 'signUpError');
  });

  // ─── Email sign in ────────────────────────────────────────────────────────────

  const signInBtn = document.getElementById('signInButton');
  document.getElementById('signInFormElement')?.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors();
    const email = document.getElementById('signInEmail').value.trim();
    const password = document.getElementById('signInPassword').value;

    if (!isValidEmail(email)) return setFieldError('signInEmailError', 'Please enter a valid email address');
    if (!password) return setFieldError('signInPasswordError', 'Password is required');

    setLoading(signInBtn, true);
    try {
      const tokens = await signInWithEmail(email, password);
      if (!tokens.emailConfirmed) {
        await storePendingVerification(tokens);
        await resendVerificationEmail(tokens.email).catch(() => {});
        setLoading(signInBtn, false);
        return showVerificationPending(tokens.email);
      }
      await updateLastLogin(tokens.accessToken);
      if (rememberEmailEl?.checked) localStorage.setItem('smartscraper_remembered_email', email);
      else localStorage.removeItem('smartscraper_remembered_email');
      await storeSession(tokens);
      onAuthSuccess();
    } catch (err) {
      console.error('Sign in error:', err);
      setLoading(signInBtn, false);
      const messages = {
        'invalid_credentials': 'Invalid email or password. Please try again.',
        'email_not_confirmed': 'Please verify your email before signing in.',
        'user_not_found': 'No account found with this email address.',
        'too_many_requests': 'Too many attempts. Please try again later.',
      };
      setFormError('signInError', messages[err.code?.toLowerCase()] || err.message || 'Failed to sign in. Please try again.');
    }
  });

  // ─── Email sign up ────────────────────────────────────────────────────────────

  const signUpBtn = document.getElementById('signUpButton');
  document.getElementById('signUpFormElement')?.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors();
    const email = document.getElementById('signUpEmail').value.trim();
    const password = document.getElementById('signUpPassword').value;
    const confirm = document.getElementById('signUpPasswordConfirm').value;

    let hasError = false;
    if (!isValidEmail(email)) { setFieldError('signUpEmailError', 'Please enter a valid email address'); hasError = true; }
    if (password.length < 6) { setFieldError('signUpPasswordError', 'Password must be at least 6 characters'); hasError = true; }
    if (password !== confirm) { setFieldError('signUpPasswordConfirmError', 'Passwords do not match'); hasError = true; }
    if (hasError) return;

    setLoading(signUpBtn, true);
    try {
      const tokens = await signUpWithEmail(email, password);
      await storePendingVerification(tokens);
      setLoading(signUpBtn, false);
      showVerificationPending(tokens.email);
    } catch (err) {
      console.error('Sign up error:', err);
      setLoading(signUpBtn, false);
      const messages = {
        'user_already_exists': 'An account with this email already exists.',
        'weak_password': 'Password is too weak. Please use a stronger password.',
      };
      setFormError('signUpError', messages[err.code?.toLowerCase()] || err.message || 'Failed to create account. Please try again.');
    }
  });

  // ─── Password reset ───────────────────────────────────────────────────────────

  const resetBtn = document.getElementById('resetButton');
  document.getElementById('passwordResetFormElement')?.addEventListener('submit', async e => {
    e.preventDefault();
    clearResetMessages();
    const email = document.getElementById('resetEmail').value.trim();
    if (!email) return setFormError('resetError', 'Please enter your email address.');

    setLoading(resetBtn, true);
    try {
      await sendPasswordReset(email);
      document.getElementById('resetSuccess').textContent = 'Password reset email sent! Check your inbox.';
      document.getElementById('resetEmail').value = '';
    } catch (err) {
      console.error('Password reset error:', err);
      setFormError('resetError', err.message || 'Failed to send password reset email.');
    } finally {
      setLoading(resetBtn, false);
    }
  });

  // ─── Email verification pending ───────────────────────────────────────────────

  const checkVerBtn = document.getElementById('checkVerificationButton');
  checkVerBtn?.addEventListener('click', async () => {
    clearVerificationMessages();
    setLoading(checkVerBtn, true);
    try {
      const { pendingAccessToken, pendingRefreshToken } = await new Promise(r =>
        chrome.storage.session.get(['pendingAccessToken', 'pendingRefreshToken'], r)
      );
      const { pendingUserEmail, pendingUserId } = await new Promise(r =>
        chrome.storage.local.get(['pendingUserEmail', 'pendingUserId'], r)
      );
      if (!pendingAccessToken) throw new AuthError('NO_PENDING', 'No pending verification found');

      const verified = await isEmailVerified(pendingAccessToken);
      if (!verified) {
        setLoading(checkVerBtn, false);
        return void (document.getElementById('verificationError').textContent =
          'Email not verified yet. Please click the link in your email first.');
      }

      await chrome.storage.local.set({ isAuthenticated: true, userEmail: pendingUserEmail, userId: pendingUserId, refreshToken: pendingRefreshToken });
      await new Promise(r => chrome.storage.session.set({ accessToken: pendingAccessToken, tokenExpiry: Date.now() + 3600 * 1000 }, r));
      await chrome.storage.local.remove(['pendingVerification', 'pendingUserEmail', 'pendingUserId']);
      await new Promise(r => chrome.storage.session.remove(['pendingAccessToken', 'pendingRefreshToken'], r));
      onAuthSuccess();
    } catch (err) {
      console.error('Verification check error:', err);
      setLoading(checkVerBtn, false);
      document.getElementById('verificationError').textContent = 'Failed to check verification status. Please try again.';
    }
  });

  const resendBtn = document.getElementById('resendVerificationButton');
  resendBtn?.addEventListener('click', async () => {
    clearVerificationMessages();
    resendBtn.disabled = true;
    resendBtn.textContent = 'Sending...';
    try {
      const { pendingUserEmail } = await new Promise(r => chrome.storage.local.get(['pendingUserEmail'], r));
      if (!pendingUserEmail) throw new Error('No pending email found');
      await resendVerificationEmail(pendingUserEmail);
      document.getElementById('verificationSuccess').textContent = 'Verification email sent! Check your inbox.';
    } catch (err) {
      console.error('Resend verification error:', err);
      document.getElementById('verificationError').textContent = 'Failed to resend email. Please try again.';
    } finally {
      resendBtn.disabled = false;
      resendBtn.textContent = 'Resend verification email';
    }
  });

  document.getElementById('backToSignInButton')?.addEventListener('click', () => {
    chrome.storage.local.remove(['pendingVerification', 'pendingUserEmail', 'pendingUserId']);
    chrome.storage.session.remove(['pendingAccessToken', 'pendingRefreshToken']);
    document.getElementById('verificationPending')?.classList.remove('active');
    signInForm?.classList.add('active');
    clearErrors();
  });
});
