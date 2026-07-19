/* =============================================================
   WEDDING INVITATION — script.js
   Features: Loading, Scroll Animations, Lightbox,
             Copy-to-Clipboard, RSVP Form, Supabase Integration
============================================================= */

'use strict';

/* =============================================================
   SUPABASE CONFIGURATION
   ─────────────────────────────────────────────────────────────
   1. Go to https://supabase.com and create a new project.
   2. Replace the values below with your project's URL and
      anon (public) key from: Project Settings → API.
   3. Create the "messages" table by running this SQL in the
      Supabase SQL Editor:

      CREATE TABLE IF NOT EXISTS messages (
        id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
        name        text NOT NULL,
        attendance  text NOT NULL,
        message     text NOT NULL,
        created_at  timestamptz DEFAULT now()
      );

      -- Enable Row Level Security
      ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

      -- Allow anyone to insert (guests submitting RSVP)
      CREATE POLICY "insert_messages" ON messages
        FOR INSERT WITH CHECK (true);

      -- Allow anyone to read messages
      CREATE POLICY "read_messages" ON messages
        FOR SELECT USING (true);

   4. Enable Realtime on the table:
      Supabase Dashboard → Database → Replication → enable for "messages"
============================================================= */

const SUPABASE_URL      = 'YOUR_SUPABASE_URL';       // e.g. https://xyzxyz.supabase.co
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';  // public anon key

const isSupabaseReady =
  SUPABASE_URL      !== 'YOUR_SUPABASE_URL' &&
  SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

let db = null;
let countdownInterval = null;
let hasEnteredMainExperience = false;
let autoScrollTimer = null;
let autoScrollActive = false;
let autoScrollSectionIndex = 0;

if (isSupabaseReady) {
  try {
    if (window.supabase?.createClient) {
      db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } else {
      console.warn('[Supabase] CDN not loaded. Running in local/demo mode.');
    }
  } catch (err) {
    console.error('[Supabase] Failed to initialize client:', err.message);
  }
}

/* =============================================================
   FLOWER PETALS PARTICLE EFFECT
============================================================= */
function initPetalsEffect() {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) return;

  const canvas = document.getElementById('petals-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const PETAL_COLORS = ['#E8B4A0', '#D9BE8D', '#F0C9B8', '#C3A26C', '#E3C9A8'];
  const PETAL_COUNT  = 22;

  let width, height, petals;

  function resizeCanvas() {
    width  = canvas.width  = window.innerWidth;
    height = canvas.height = window.innerHeight;
  }

  function createPetal(startAtTop) {
    return {
      x: Math.random() * width,
      y: startAtTop ? -20 - Math.random() * 120 : Math.random() * height,
      size: 6 + Math.random() * 7,
      speedY: 0.35 + Math.random() * 0.55,
      swayAmp: 18 + Math.random() * 28,
      swaySpeed: 0.35 + Math.random() * 0.5,
      swayOffset: Math.random() * Math.PI * 2,
      rotation: Math.random() * 360,
      rotationSpeed: (Math.random() - 0.5) * 1.1,
      color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
      opacity: 0.45 + Math.random() * 0.4,
    };
  }

  function drawPetal(p, t) {
    const swayX = Math.sin(t * p.swaySpeed + p.swayOffset) * p.swayAmp;
    ctx.save();
    ctx.translate(p.x + swayX, p.y);
    ctx.rotate((p.rotation * Math.PI) / 180);
    ctx.globalAlpha = p.opacity;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    // Bentuk kelopak: elips ramping menyerupai daun bunga
    ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function animate(timestamp) {
    ctx.clearRect(0, 0, width, height);
    const t = timestamp / 1000;

    petals.forEach((p) => {
      p.y += p.speedY;
      p.rotation += p.rotationSpeed;

      if (p.y > height + 20) {
        Object.assign(p, createPetal(true));
      }

      drawPetal(p, t);
    });

    requestAnimationFrame(animate);
  }

  resizeCanvas();
  petals = Array.from({ length: PETAL_COUNT }, () => createPetal(false));

  window.addEventListener('resize', resizeCanvas);
  requestAnimationFrame(animate);
}

initPetalsEffect();

/* =============================================================
   LOADING SCREEN
============================================================= */
function initInvitationApp() {
  const loadingScreen = document.getElementById('loading-screen');
  const mainContent   = document.getElementById('main-content');
  const body          = document.body;
  const openingCover  = document.getElementById('opening-cover');

  body.classList.add('invitation-locked');
  setupOpeningCover();
  startCountdown();

  // Immediate failsafe: never keep content hidden.
  mainContent?.classList.add('visible');

  // Show loading screen for 3 seconds, then reveal opening cover
  setTimeout(() => {
    loadingScreen?.classList.add('hidden');

    setTimeout(() => {
      mainContent?.classList.add('visible');
    }, 350);
  }, 3000);

  // Hard failsafe in case external assets delay page lifecycle.
  setTimeout(() => {
    loadingScreen?.classList.add('hidden', 'force-hide');
    mainContent?.classList.add('visible', 'force-visible');
  }, 6000);

  // If opening cover is disabled/hidden, auto-enter main experience.
  if (!openingCover || window.getComputedStyle(openingCover).display === 'none') {
    enterMainExperience();
  }
}

function enterMainExperience() {
  if (hasEnteredMainExperience) return;
  hasEnteredMainExperience = true;

  document.body.classList.remove('invitation-locked');
  document.querySelector('.hero-content')?.classList.add('animate');
  initScrollAnimations();
  window.setTimeout(() => {
    startAutoScroll();
  }, 700);
  fetchAndDisplayWishes();
  subscribeToRealtimeWishes();
}

window.startAutoScroll = startAutoScroll;
window.pauseAutoScroll = pauseAutoScroll;

window.addEventListener('load', () => {
  setTimeout(() => {
    if (!hasEnteredMainExperience) {
      startAutoScroll();
    }
  }, 1200);
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initInvitationApp, { once: true });
} else {
  initInvitationApp();
}

function setupOpeningCover() {
  const openButton   = document.getElementById('open-invitation-btn');
  const openingCover = document.getElementById('opening-cover');
  const guestNameEl  = document.getElementById('guest-name-display');
  const guestName    = getGuestNameFromUrl();

  if (guestNameEl) {
    guestNameEl.textContent = guestName;
  }

  if (!openButton || !openingCover) return;

  openButton.addEventListener('click', () => {
    openingCover.classList.add('opening');
    openButton.disabled = true;

    playBackgroundMusic();

    setTimeout(() => {
      openingCover.classList.add('hidden');
      enterMainExperience();
    }, 450);
  }, { once: true });
}

/* =============================================================
   BACKGROUND MUSIC
============================================================= */
const bgMusic     = document.getElementById('bg-music');
const musicToggle = document.getElementById('music-toggle');

function playBackgroundMusic() {
  if (!bgMusic) return;
  bgMusic.volume = 0.5;
  bgMusic.play()
    .then(() => setMusicToggleState(true))
    .catch(() => setMusicToggleState(false)); // browser masih memblokir → tunggu klik tombol
}

function setMusicToggleState(isPlaying) {
  if (!musicToggle) return;
  musicToggle.classList.toggle('is-playing', isPlaying);
  musicToggle.setAttribute('aria-pressed', String(isPlaying));
  musicToggle.setAttribute('aria-label', isPlaying ? 'Jeda musik' : 'Putar musik');
}

if (musicToggle && bgMusic) {
  musicToggle.addEventListener('click', () => {
    if (bgMusic.paused) {
      bgMusic.play().then(() => setMusicToggleState(true)).catch(() => {});
    } else {
      bgMusic.pause();
      setMusicToggleState(false);
    }
  });
}

function getGuestNameFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const rawGuest = params.get('to') || params.get('guest') || params.get('nama');

  if (!rawGuest) {
    return 'Bapak/Ibu/Saudara/i';
  }

  return rawGuest.replace(/\+/g, ' ').trim().slice(0, 120) || 'Bapak/Ibu/Saudara/i';
}

function startCountdown() {
  const targetDate = new Date('2026-05-30T08:00:00+07:00').getTime();

  const render = () => {
    const now = Date.now();
    const distance = Math.max(targetDate - now, 0);

    const days = Math.floor(distance / (1000 * 60 * 60 * 24));
    const hours = Math.floor((distance / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((distance / (1000 * 60)) % 60);
    const seconds = Math.floor((distance / 1000) % 60);

    setCountdownValue('countdown-days', days);
    setCountdownValue('countdown-hours', hours);
    setCountdownValue('countdown-minutes', minutes);
    setCountdownValue('countdown-seconds', seconds);

    if (distance === 0 && countdownInterval) {
      clearInterval(countdownInterval);
    }
  };

  render();
  countdownInterval = window.setInterval(render, 1000);
}

function setCountdownValue(id, value) {
  const element = document.getElementById(id);
  if (element) {
    element.textContent = String(value).padStart(2, '0');
  }
}

/* =============================================================
   SMOOTH SCROLL HELPER
============================================================= */
/**
 * Smooth-scrolls to a section by its ID.
 * @param {string} sectionId - The id attribute of the target element.
 */
function scrollToSection(sectionId) {
  const target = document.getElementById(sectionId);
  if (target) {
    scrollElementIntoView(target);
  }
}

/* Kecepatan auto-scroll dalam pixel per detik.
   Makin kecil angkanya, makin lambat & halus geraknya. */
const AUTO_SCROLL_SPEED = 18;

function startAutoScroll() {
  cancelAnimationFrame(autoScrollTimer);
  autoScrollActive = true;
  let lastTimestamp = null;

  const scrollStep = (timestamp) => {
    if (!autoScrollActive) return;

    if (lastTimestamp === null) lastTimestamp = timestamp;
    const deltaSeconds = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;

    const mainContent = document.getElementById('main-content');
    const useMainContent = mainContent && getComputedStyle(mainContent).overflowY !== 'visible';

    const currentTop = useMainContent ? mainContent.scrollTop : window.scrollY;
    const maxTop = useMainContent
      ? Math.max(0, mainContent.scrollHeight - mainContent.clientHeight)
      : Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    let nextTop = currentTop + AUTO_SCROLL_SPEED * deltaSeconds;

    // Sampai paling bawah → putar balik ke atas dan lanjut terus-menerus
    if (nextTop >= maxTop - 1) {
      nextTop = 0;
    }

    if (useMainContent) {
      mainContent.scrollTop = nextTop;
    } else {
      window.scrollTo(0, nextTop);
    }

    autoScrollTimer = requestAnimationFrame(scrollStep);
  };

  autoScrollTimer = requestAnimationFrame(scrollStep);
}

function pauseAutoScroll() {
  autoScrollActive = false;
  cancelAnimationFrame(autoScrollTimer);
  autoScrollTimer = null;
}

/* =============================================================
   AUTO-SCROLL TOGGLE BUTTON
============================================================= */
const autoScrollToggleBtn = document.getElementById('autoscroll-toggle');

function setAutoScrollToggleState(isActive) {
  if (!autoScrollToggleBtn) return;
  autoScrollToggleBtn.classList.toggle('is-off', !isActive);
  autoScrollToggleBtn.setAttribute('aria-pressed', String(isActive));
  autoScrollToggleBtn.setAttribute('aria-label', isActive ? 'Matikan auto scroll' : 'Hidupkan auto scroll');
}

if (autoScrollToggleBtn) {
  autoScrollToggleBtn.addEventListener('click', () => {
    if (autoScrollActive) {
      pauseAutoScroll();
      setAutoScrollToggleState(false);
    } else {
      startAutoScroll();
      setAutoScrollToggleState(true);
    }
  });
}

/* =============================================================
   INTERSECTION OBSERVER — fade-in on scroll
============================================================= */
function initScrollAnimations() {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('animated');
        } else {
          entry.target.classList.remove('animated');
        }
      });
    },
    { threshold: 0.15, rootMargin: '0px 0px -15% 0px' }
  );

  document.querySelectorAll('.animate-on-scroll').forEach((el) => {
    observer.observe(el);
  });
}

/* =============================================================
   GALLERY LIGHTBOX
============================================================= */
const GALLERY_IMAGES = [
  {
    src: 'assets/image/gallery.jpeg',
    alt: 'Wedding couple portrait',
  },
  {
    src: 'assets/image/gallery1.jpeg',
    alt: 'Wedding rings detail',
  },
  {
    src: 'assets/image/gallery2.jpeg',
    alt: 'Wedding ceremony flowers',
  },
  {
    src: 'assets/image/gallery3.jpeg',
    alt: 'Wedding reception venue',
  },
  {
    src: 'assets/image/gallery4.jpeg',
    alt: 'Couple walking together',
  },
  {
    src: 'assets/image/gallery5.jpeg',
    alt: 'Wedding decoration',
  },
];

let currentIndex = 0;

/**
 * Opens the lightbox and shows the image at the given index.
 * @param {number} index
 */
function openLightbox(index) {
  currentIndex = index;
  const lightbox = document.getElementById('lightbox');
  const img      = document.getElementById('lightbox-img');
  const counter  = document.getElementById('lightbox-counter');

  img.src = GALLERY_IMAGES[currentIndex].src;
  img.alt = GALLERY_IMAGES[currentIndex].alt;

  if (counter) {
    counter.textContent = `${currentIndex + 1} / ${GALLERY_IMAGES.length}`;
  }

  lightbox.classList.add('active');
  document.body.style.overflow = 'hidden';
  document.getElementById('lightbox-img').focus();
}

/** Closes the lightbox. */
function closeLightbox() {
  document.getElementById('lightbox').classList.remove('active');
  document.body.style.overflow = '';
}

/**
 * Moves the lightbox by `direction` steps (+1 or -1).
 * @param {number} direction
 */
function changeLightbox(direction) {
  currentIndex =
    (currentIndex + direction + GALLERY_IMAGES.length) % GALLERY_IMAGES.length;

  const img     = document.getElementById('lightbox-img');
  const counter = document.getElementById('lightbox-counter');

  // Brief fade for smooth transition
  img.style.opacity = '0';
  setTimeout(() => {
    img.src = GALLERY_IMAGES[currentIndex].src;
    img.alt = GALLERY_IMAGES[currentIndex].alt;
    img.style.opacity = '1';
    if (counter) {
      counter.textContent = `${currentIndex + 1} / ${GALLERY_IMAGES.length}`;
    }
  }, 150);
}

// Keyboard navigation for lightbox
document.addEventListener('keydown', (e) => {
  const lb = document.getElementById('lightbox');
  if (!lb || !lb.classList.contains('active')) return;

  switch (e.key) {
    case 'Escape':      closeLightbox();       break;
    case 'ArrowLeft':   changeLightbox(-1);    break;
    case 'ArrowRight':  changeLightbox(1);     break;
  }
});

/* =============================================================
   COPY TO CLIPBOARD
============================================================= */
/**
 * Copies the text content of an element to the clipboard,
 * then shows a brief success message.
 * @param {string} sourceId  - ID of the element whose text to copy.
 * @param {string} successId - ID of the success message element.
 */
function copyToClipboard(sourceId, successId) {
  const text       = document.getElementById(sourceId)?.textContent?.trim() ?? '';
  const successEl  = document.getElementById(successId);

  const showSuccess = () => {
    if (!successEl) return;
    successEl.classList.add('visible');
    setTimeout(() => successEl.classList.remove('visible'), 2600);
  };

  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(showSuccess).catch(() => {
      legacyCopy(text, showSuccess);
    });
  } else {
    legacyCopy(text, showSuccess);
  }
}

/**
 * Fallback copy using a temporary textarea (for non-HTTPS or older browsers).
 */
function legacyCopy(text, callback) {
  const textarea        = document.createElement('textarea');
  textarea.value        = text;
  textarea.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (ok && callback) callback();
}

/* =============================================================
   RSVP FORM
============================================================= */
const rsvpForm  = document.getElementById('rsvp-form');
const submitBtn = document.getElementById('btn-submit');

if (rsvpForm) {
  rsvpForm.addEventListener('submit', handleFormSubmit);
}

async function handleFormSubmit(e) {
  e.preventDefault();

  const nameEl       = document.getElementById('guest-name');
  const attendanceEl = document.querySelector('input[name="attendance"]:checked');
  const messageEl    = document.getElementById('guest-message');

  // ── Client-side validation ───────────────────────────────
  let valid = true;

  if (!nameEl.value.trim()) {
    showFieldError('error-name', 'Please enter your name.');
    nameEl.classList.add('invalid');
    valid = false;
  } else {
    clearFieldError('error-name');
    nameEl.classList.remove('invalid');
  }

  if (!attendanceEl) {
    showFieldError('error-attendance', 'Please select your attendance.');
    valid = false;
  } else {
    clearFieldError('error-attendance');
  }

  if (!messageEl.value.trim()) {
    showFieldError('error-message', 'Please write a short wish.');
    messageEl.classList.add('invalid');
    valid = false;
  } else {
    clearFieldError('error-message');
    messageEl.classList.remove('invalid');
  }

  if (!valid) return;

  // ── Sanitise ─────────────────────────────────────────────
  const payload = {
    name:       nameEl.value.trim().slice(0, 120),
    attendance: attendanceEl.value,
    message:    messageEl.value.trim().slice(0, 500),
  };

  // ── Submit ────────────────────────────────────────────────
  setSubmitLoading(true);

  if (!db) {
    // Demo mode: show card locally (no persistence)
    simulateInsert(payload);
    rsvpForm.reset();
    setSubmitLoading(false);
    return;
  }

  const { error } = await db.from('messages').insert([payload]);

  setSubmitLoading(false);

  if (error) {
    console.error('[Supabase] Insert error:', error.message);
    showFieldError('error-message', 'Something went wrong. Please try again.');
    return;
  }

  rsvpForm.reset();
  // Realtime subscription will auto-prepend the new card
}

function setSubmitLoading(isLoading) {
  if (!submitBtn) return;
  submitBtn.disabled = isLoading;
  submitBtn.classList.toggle('loading', isLoading);
}

function showFieldError(id, message) {
  const el = document.getElementById(id);
  if (el) el.textContent = message;
}

function clearFieldError(id) {
  const el = document.getElementById(id);
  if (el) el.textContent = '';
}

/* Demo mode: insert card without Supabase */
function simulateInsert(payload) {
  addWishCard({ ...payload, created_at: new Date().toISOString() }, true);
}

/* =============================================================
   FETCH & DISPLAY WISHES
============================================================= */
async function fetchAndDisplayWishes() {
  const list = document.getElementById('wishes-list');
  if (!list) return;

  if (!db) {
    list.innerHTML = '<p class="wishes-status">Be the first to leave a wish!</p>';
    return;
  }

  const { data, error } = await db
    .from('messages')
    .select('id, name, attendance, message, created_at')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('[Supabase] Fetch error:', error.message);
    list.innerHTML = '<p class="wishes-status">Could not load wishes. Please check your Supabase settings.</p>';
    return;
  }

  list.innerHTML = '';

  if (!data || data.length === 0) {
    list.innerHTML = '<p class="wishes-status">Be the first to leave a wish!</p>';
    return;
  }

  data.forEach((wish) => addWishCard(wish, false));
}

/**
 * Creates and inserts a wish card into the DOM.
 * @param {Object}  wish    - { name, attendance, message, created_at }
 * @param {boolean} prepend - If true, prepend; otherwise append.
 */
function addWishCard(wish, prepend = false) {
  const list = document.getElementById('wishes-list');
  if (!list) return;

  // Remove "empty" message if present
  const emptyMsg = list.querySelector('.wishes-status');
  if (emptyMsg) emptyMsg.remove();

  const dateStr = formatDate(wish.created_at);
  const isAttending  = wish.attendance === 'Attending';
  const badgeClass   = isAttending ? 'attending' : 'not-attending';
  const badgeLabel   = isAttending ? '✓ Attending' : '✗ Unable to attend';

  const card = document.createElement('article');
  card.className  = 'wish-card';
  card.setAttribute('aria-label', `Wish from ${sanitise(wish.name)}`);

  // All user-supplied text is sanitised before being set as textContent
  // (never inserted as raw HTML) to prevent XSS.
  const header = document.createElement('div');
  header.className = 'wish-header';

  const nameEl = document.createElement('span');
  nameEl.className   = 'wish-name';
  nameEl.textContent = wish.name;

  const badge = document.createElement('span');
  badge.className   = `wish-badge ${badgeClass}`;
  badge.textContent = badgeLabel;

  header.appendChild(nameEl);
  header.appendChild(badge);

  const msgEl = document.createElement('p');
  msgEl.className   = 'wish-message';
  msgEl.textContent = `"${wish.message}"`;

  const dateEl = document.createElement('p');
  dateEl.className   = 'wish-date';
  dateEl.textContent = dateStr;

  card.appendChild(header);
  card.appendChild(msgEl);
  card.appendChild(dateEl);

  if (prepend) {
    list.prepend(card);
  } else {
    list.appendChild(card);
  }
}

/** Formats an ISO date string to a readable form. */
function formatDate(isoString) {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

/**
 * Returns a plain-text string (used only for aria-label, not innerHTML).
 * All card content is set via textContent — this helper is a safety reminder.
 */
function sanitise(str) {
  return String(str ?? '').slice(0, 200);
}

/* =============================================================
   SUPABASE REALTIME — live new wishes
============================================================= */
function subscribeToRealtimeWishes() {
  if (!db) return;

  db.channel('public:messages')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages' },
      (payload) => {
        if (payload?.new) {
          addWishCard(payload.new, true);
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        console.log('[Supabase] Realtime subscribed to messages table.');
      }
    });
}

/* =============================================================
   FLOWER ANIMATIONS — scroll-triggered decorative flowers
============================================================= */
function initFlowerAnimations() {
  const flowersSection = document.querySelector('.flowers-section');
  if (!flowersSection) return;

  const flowerItems = document.querySelectorAll('.flower-item');
  let hasTriggered = false;

  const flowerObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && !hasTriggered) {
          hasTriggered = true;
          // Trigger flowers to appear with staggered animation
          flowerItems.forEach((flower) => {
            const delay = parseInt(flower.getAttribute('data-flower-delay') || '0');
            setTimeout(() => {
              flower.classList.add('flower-visible');
            }, delay * 150);
          });
          // Stop observing after animation is triggered
          flowerObserver.unobserve(flowersSection);
        }
      });
    },
    { threshold: 0.1, rootMargin: '0px 0px 100px 0px' }
  );

  flowerObserver.observe(flowersSection);
}

// Initialize flower animations when entering main experience
const originalEnterMainExperience = enterMainExperience;
enterMainExperience = function() {
  originalEnterMainExperience.call(this);
  initFlowerAnimations();
};



