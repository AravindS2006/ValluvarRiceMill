import { ui, type Locale } from '../data/site';
import { bagsFor, composeEnquiry, cookingFor, emailLink, selectedProduct, validateEnquiry, whatsappLink, type Enquiry } from '../lib/enquiry';

const locale: Locale = document.body.dataset.locale === 'ta' ? 'ta' : 'en';
const copy = ui[locale];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const mobileMedia = window.matchMedia('(max-width: 650px)');
const header = document.querySelector<HTMLElement>('.site-header');
const menu = document.querySelector<HTMLButtonElement>('.menu-toggle');
const closeMenu = () => { header?.classList.remove('nav-open'); document.body.classList.remove('menu-open'); menu?.setAttribute('aria-expanded', 'false'); };
menu?.addEventListener('click', () => { const open = menu.getAttribute('aria-expanded') !== 'true'; header?.classList.toggle('nav-open', open); menu.setAttribute('aria-expanded', String(open)); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && header?.classList.contains('nav-open')) { closeMenu(); menu?.focus(); } });
document.addEventListener('click', event => { if (header && !header.contains(event.target as Node)) closeMenu(); });
window.matchMedia('(min-width: 1101px)').addEventListener('change', closeMenu);
document.querySelectorAll('#main-nav a').forEach(link => link.addEventListener('click', closeMenu));
menu?.addEventListener('click', () => document.body.classList.toggle('menu-open', header?.classList.contains('nav-open')));

// Native dialogs provide Escape handling and focus containment. Explicitly restore focus.
document.querySelectorAll<HTMLButtonElement>('[data-open-dialog]').forEach(button => {
  const dialog = document.getElementById(button.dataset.openDialog!) as HTMLDialogElement | null;
  button.addEventListener('click', () => { dialog?.showModal(); });
  dialog?.querySelector('[data-close-dialog]')?.addEventListener('click', () => dialog.close());
  dialog?.addEventListener('close', () => button.focus());
  dialog?.addEventListener('click', event => { const bounds = dialog.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close(); });
});

interface VideoState { video: HTMLVideoElement; shell: HTMLElement; button: HTMLButtonElement; ratio: number; pausedByUser: boolean; explicitPlay: boolean; failed: boolean }
const videos: VideoState[] = [];
const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
function setVideoState(state: VideoState, playing: boolean) {
  state.shell.classList.toggle('is-playing', playing);
  const label = playing ? copy.pause : copy.resume;
  state.button.setAttribute('aria-label', label);
  state.button.setAttribute('aria-pressed', String(playing));
  const icon = state.button.querySelector('[data-video-icon]'); if (icon) icon.textContent = playing ? 'Ⅱ' : '▶';
  const text = state.button.querySelector('[data-video-label]'); if (text) text.textContent = label;
}
async function play(state: VideoState) {
  if (state.failed) return;
  state.video.muted = true;
  state.video.defaultMuted = true;
  state.video.playsInline = true;
  if (!state.video.src) { state.video.src = mobileMedia.matches && state.video.dataset.mobileSrc ? state.video.dataset.mobileSrc : state.video.dataset.src!; state.video.load(); }
  try { await state.video.play(); } catch { setVideoState(state, false); }
}
function reconcileVideos() {
  const active = videos.filter(v => v.ratio >= .2 && !v.pausedByUser && !v.failed && (v.explicitPlay || (!reducedMotion.matches && !connection?.saveData))).sort((a, b) => b.ratio - a.ratio)[0];
  videos.forEach(state => { if (state === active && !document.hidden) { if (state.video.paused) void play(state); } else state.video.pause(); });
}
const videoObserver = new IntersectionObserver(entries => { entries.forEach(entry => { const state = videos.find(v => v.video === entry.target); if (state) state.ratio = entry.intersectionRatio; }); reconcileVideos(); }, { threshold: [0, .2, .5, .8, 1] });
document.querySelectorAll<HTMLVideoElement>('[data-lazy-video]').forEach(video => {
  const shell = video.closest<HTMLElement>('[data-video-shell]')!;
  const button = shell.querySelector<HTMLButtonElement>('[data-video-toggle]')!;
  const state: VideoState = { video, shell, button, ratio: 0, pausedByUser: false, explicitPlay: false, failed: false };
  videos.push(state);
  video.addEventListener('playing', () => setVideoState(state, true));
  video.addEventListener('pause', () => setVideoState(state, false));
  video.addEventListener('error', () => { state.failed = true; setVideoState(state, false); shell.querySelector<HTMLElement>('.video-failure')!.hidden = false; button.hidden = true; });
  button.addEventListener('click', () => { if (!video.paused) { state.pausedByUser = true; video.pause(); } else { state.pausedByUser = false; state.explicitPlay = true; videos.forEach(other => { if (other !== state) other.video.pause(); }); void play(state); } });
  videoObserver.observe(video);
});
document.addEventListener('visibilitychange', reconcileVideos);
reducedMotion.addEventListener('change', () => { videos.forEach(v => v.explicitPlay = false); reconcileVideos(); });
mobileMedia.addEventListener('change', reconcileVideos);

// Load the third-party map only after an explicit, keyboard-accessible request.
document.querySelectorAll<HTMLDetailsElement>('[data-location-map]').forEach(details => {
  details.addEventListener('toggle', () => {
    const frame = details.querySelector<HTMLIFrameElement>('[data-map-frame]');
    if (details.open && frame && !frame.hasAttribute('src')) frame.src = frame.dataset.src!;
  });
});

const form = document.querySelector<HTMLFormElement>('#enquiry-form');
if (form) {
  const productInput = form.elements.namedItem('product') as HTMLSelectElement;
  const params = new URLSearchParams(location.search);
  productInput.value = selectedProduct(params.get('product'));
  const qty = Number(params.get('quantity'));
  if (Number.isFinite(qty) && qty > 0 && qty <= 1000000) (form.elements.namedItem('quantity') as HTMLInputElement).value = String(qty);
  const unit = params.get('unit');
  if (unit === 'kg' || unit === 'tonnes' || unit === 'bags') (form.elements.namedItem('unit') as HTMLSelectElement).value = unit;
  const result = document.querySelector<HTMLElement>('[data-enquiry-result]')!;
  const summary = document.querySelector<HTMLTextAreaElement>('#enquiry-summary')!;
  const status = form.querySelector<HTMLElement>('[data-form-status]')!;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const raw = new FormData(form);
    const data = Object.fromEntries([...raw].map(([key, value]) => [key, String(value).trim()])) as unknown as Enquiry;
    const errors = validateEnquiry(data, locale);
    form.querySelectorAll('[aria-invalid]').forEach(field => field.removeAttribute('aria-invalid'));
    form.querySelectorAll('.field-error').forEach(error => error.textContent = '');
    status.textContent = '';
    if (Object.keys(errors).length) {
      result.hidden = true;
      for (const [field, message] of Object.entries(errors)) { const input = form.elements.namedItem(field) as HTMLElement; input?.setAttribute('aria-invalid', 'true'); const error = document.getElementById(`${field}-error`); if (error) error.textContent = message; }
      status.textContent = copy.required;
      form.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
      return;
    }
    summary.value = composeEnquiry(data, locale);
    const link = whatsappLink(form.dataset.whatsapp || '', summary.value);
    const whatsapp = document.querySelector<HTMLAnchorElement>('[data-whatsapp-link]')!;
    whatsapp.hidden = !link;
    if (link) whatsapp.href = link;
    const mail = emailLink(form.dataset.email || '', locale === 'ta' ? 'வள்ளுவர் — மொத்த விற்பனை விசாரணை' : 'Valluvar — Wholesale enquiry', summary.value);
    const email = document.querySelector<HTMLAnchorElement>('[data-email-link]');
    if (email) { email.hidden = !mail; if (mail) email.href = mail; }
    document.querySelector<HTMLElement>('[data-handoff-note]')!.textContent = link ? copy.handoffNote : copy.noSend;
    document.querySelector<HTMLElement>('[data-copy-status]')!.textContent = '';
    result.hidden = false;
    result.focus({ preventScroll: true });
    result.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'center' });
  });
  // A prepared message must never silently become stale when fields change.
  form.addEventListener('input', () => { result.hidden = true; });
  document.querySelector('[data-copy-enquiry]')?.addEventListener('click', async () => {
    const status = document.querySelector<HTMLElement>('[data-copy-status]')!;
    try { if (!navigator.clipboard) throw new Error('Clipboard unavailable'); await navigator.clipboard.writeText(summary.value); status.textContent = copy.copied; }
    catch { summary.focus(); summary.select(); status.textContent = copy.copyFailed; }
  });
}

const chapters = document.querySelectorAll<HTMLElement>('[data-chapter]');
if (chapters.length) {
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    document.querySelectorAll('[data-chapter-link]').forEach(link => { if ((link as HTMLElement).dataset.chapterLink === (entry.target as HTMLElement).dataset.chapter) link.setAttribute('aria-current', 'step'); else link.removeAttribute('aria-current'); });
    document.querySelectorAll<HTMLElement>('[data-journey-panel]').forEach(panel => { panel.hidden = panel.dataset.journeyPanel !== (entry.target as HTMLElement).dataset.chapter; });
  }), { rootMargin: '-15% 0px -60% 0px' });
  chapters.forEach(chapter => observer.observe(chapter));
}

const scenes = document.querySelectorAll<HTMLElement>('[data-scene]');
if (scenes.length) {
  scenes.forEach(scene => {
    scene.dataset.motion = String(!reducedMotion.matches);
    const motion = scene.querySelector<HTMLButtonElement>('[data-scene-motion]')!;
    const refreshMotion = () => { const enabled = scene.dataset.motion === 'true'; motion.setAttribute('aria-pressed', String(enabled)); motion.querySelector('[data-motion-label]')!.textContent = enabled ? copy.pause : copy.resume; motion.querySelector('span[aria-hidden]')!.textContent = enabled ? 'Ⅱ' : '▶'; };
    refreshMotion();
    motion.addEventListener('click', () => { scene.dataset.motion = String(scene.dataset.motion !== 'true'); refreshMotion(); scene.dispatchEvent(new Event('rice-motion')); });
    reducedMotion.addEventListener('change', () => { scene.dataset.motion = String(!reducedMotion.matches); refreshMotion(); scene.dispatchEvent(new Event('rice-motion')); });
    scene.querySelectorAll<HTMLButtonElement>('[data-scene-stage]').forEach(button => button.addEventListener('click', () => {
      scene.dataset.stage = button.dataset.sceneStage;
      scene.querySelectorAll('[data-scene-stage]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      const description = scene.querySelector<HTMLElement>('[data-stage-description]');
      if (description) description.textContent = JSON.parse(description.dataset.descriptions!)[Number(button.dataset.sceneStage)];
      scene.dispatchEvent(new Event('rice-stage'));
    }));
  });
  const activate = (scene: HTMLElement) => {
    if (scene.dataset.loading === 'true') return;
    scene.dataset.loading = 'true';
    const button = scene.querySelector<HTMLButtonElement>('[data-scene-activate]')!;
    button.disabled = true;
    void import('./scenes').then(module => module.mountScene(scene)).catch(() => { button.hidden = true; scene.querySelector<HTMLElement>('[data-scene-motion]')!.hidden = true; });
  };
  scenes.forEach(scene => scene.querySelector('[data-scene-activate]')?.addEventListener('click', () => activate(scene)));
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    observer.unobserve(entry.target);
    if (!mobileMedia.matches && !connection?.saveData) activate(entry.target as HTMLElement);
  }), { rootMargin: '0px' });
  scenes.forEach(scene => observer.observe(scene));
}

if (document.querySelector('.hero') && !reducedMotion.matches && !mobileMedia.matches) {
  void import('gsap').then(({ gsap }) => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.hero-copy > *', { y: 26, opacity: 0, duration: 1, stagger: .09, ease: 'power3.out', clearProps: 'all' });
      gsap.from('.hero-visual .poster', { y: 40, opacity: 0, rotate: 4, duration: 1.4, delay: .2, ease: 'power3.out', clearProps: 'all' });
    });
  });
}


// ——— Experience layer: progress, header state, reveals, counters, tools ———
const toastEl = document.querySelector<HTMLElement>('[data-toast]');
let toastTimer = 0;
export function toast(message: string) {
  if (!toastEl) return;
  toastEl.textContent = message; toastEl.classList.add('is-visible');
  window.clearTimeout(toastTimer); toastTimer = window.setTimeout(() => toastEl.classList.remove('is-visible'), 2400);
}
const progress = document.querySelector<HTMLElement>('.scroll-progress span');
const backToTop = document.querySelector<HTMLButtonElement>('[data-back-to-top]');
let ticking = false;
const onScroll = () => {
  ticking = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  const y = scrollY;
  if (progress) progress.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
  header?.classList.toggle('is-scrolled', y > 40);
  document.body.classList.toggle('show-mobile-bar', y > 320);
  document.body.classList.toggle('is-scrolled', y > 40);
  if (backToTop) backToTop.hidden = y < 900;
};
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();
backToTop?.addEventListener('click', () => { scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' }); document.querySelector<HTMLElement>('.brand')?.focus({ preventScroll: true }); });

// Reveal on scroll. Classes are only added by script so content never hides without JS.
if (!reducedMotion.matches && 'IntersectionObserver' in window) {
  const targets = document.querySelectorAll<HTMLElement>('[data-reveal], .cook-intro, .cook-card, .store-card, .planner-section > div, .planner-card, .direct-card, .contact-cards-head, .chapter');
  const revealer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('is-revealed'); revealer.unobserve(entry.target);
  }), { rootMargin: '0px 0px -8% 0px', threshold: .08 });
  targets.forEach((el, i) => {
    if (el.getBoundingClientRect().top < innerHeight * .9) return;
    el.classList.add('reveal'); el.style.setProperty('--reveal-delay', `${(i % 4) * 70}ms`); revealer.observe(el);
  });
}

// Animated counters.
const counters = document.querySelectorAll<HTMLElement>('[data-count]');
if (counters.length && !reducedMotion.matches) {
  const counterObserver = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    counterObserver.unobserve(entry.target);
    const el = entry.target as HTMLElement; const end = Number(el.dataset.count); const start = performance.now();
    const step = (now: number) => { const p = Math.min(1, (now - start) / 1400); el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }), { threshold: .6 });
  counters.forEach(c => { c.textContent = '0'; counterObserver.observe(c); });
}

// Gentle 3D tilt on the flagship bag (fine pointers only).
if (!reducedMotion.matches && matchMedia('(pointer: fine)').matches) {
  document.querySelectorAll<HTMLElement>('[data-tilt]').forEach(stage => {
    stage.addEventListener('pointermove', event => {
      const r = stage.getBoundingClientRect(); const x = (event.clientX - r.left) / r.width - .5; const y = (event.clientY - r.top) / r.height - .5;
      stage.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`); stage.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
    });
    stage.addEventListener('pointerleave', () => { stage.style.setProperty('--rx', '0deg'); stage.style.setProperty('--ry', '0deg'); });
  });
}

// Copy chips.
document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach(button => button.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(button.dataset.copy!); toast(`${button.dataset.copied}: ${button.dataset.copy}`); }
  catch { toast(button.dataset.copy!); }
}));

// Share: native sheet where available, otherwise copy the link.
document.querySelectorAll<HTMLButtonElement>('[data-share]').forEach(button => button.addEventListener('click', async () => {
  const url = new URL(button.dataset.shareUrl || location.pathname, location.origin).href;
  const title = button.dataset.shareTitle || document.title;
  try {
    if (navigator.share) { await navigator.share({ title, text: title, url }); return; }
    await navigator.clipboard.writeText(url); toast(copy.linkCopied);
  } catch (error) { if ((error as DOMException)?.name !== 'AbortError') toast(url); }
}));

// Cooking calculator and timer.
document.querySelectorAll<HTMLElement>('[data-cook]').forEach(card => {
  const out = card.querySelector<HTMLOutputElement>('[data-servings]')!;
  const rice = card.querySelector<HTMLElement>('[data-rice]')!; const water = card.querySelector<HTMLElement>('[data-water]')!;
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1)).replace('.5', '½').replace(/^0½/, '½');
  let people = 4;
  const render = () => { const r = cookingFor(people); people = r.people; out.textContent = String(r.people); rice.textContent = fmt(r.rice); water.textContent = fmt(r.water); };
  card.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(b => b.addEventListener('click', () => { people += Number(b.dataset.step); render(); }));
  render();
  const timer = card.querySelector<HTMLElement>('[data-timer]')!;
  const toggle = timer.querySelector<HTMLButtonElement>('[data-timer-toggle]')!;
  const time = timer.querySelector<HTMLElement>('[data-timer-time]')!; const phase = timer.querySelector<HTMLElement>('[data-timer-phase]')!;
  const statusEl = timer.querySelector<HTMLElement>('[data-timer-status]')!;
  const ring = timer.querySelector<SVGCircleElement>('.timer-progress')!;
  const phases = [{ label: copy.cook, seconds: 15 * 60 }, { label: copy.stand, seconds: 5 * 60 }];
  let index = 0, remaining = phases[0].seconds, interval = 0, last = 0;
  const label = (text: string, icon: string) => { toggle.firstChild!.textContent = text; toggle.querySelector('span')!.textContent = icon; };
  const paint = () => {
    const m = Math.floor(remaining / 60), sec = Math.floor(remaining % 60);
    time.textContent = `${m}:${String(sec).padStart(2, '0')}`; phase.textContent = phases[index].label;
    ring.style.strokeDashoffset = String(100 - (remaining / phases[index].seconds) * 100);
    timer.dataset.phase = String(index);
  };
  const stop = () => { window.clearInterval(interval); interval = 0; };
  const tick = () => {
    const now = performance.now(); remaining -= (now - last) / 1000; last = now;
    if (remaining <= 0) {
      if (index === 0) { index = 1; remaining = phases[1].seconds; statusEl.textContent = phases[1].label; navigator.vibrate?.(200); }
      else { stop(); remaining = 0; paint(); timer.dataset.done = 'true'; label(toggle.dataset.done!, '✓'); statusEl.textContent = toggle.dataset.done!; toast(toggle.dataset.done!); navigator.vibrate?.([200, 100, 200]); return; }
    }
    paint();
  };
  toggle.addEventListener('click', () => {
    if (timer.dataset.done === 'true') return;
    if (interval) { stop(); label(toggle.dataset.start!, '▶'); return; }
    last = performance.now(); interval = window.setInterval(tick, 250); label(toggle.dataset.pause!, 'Ⅱ');
  });
  timer.querySelector('[data-timer-reset]')?.addEventListener('click', () => { stop(); index = 0; remaining = phases[0].seconds; delete timer.dataset.done; label(toggle.dataset.start!, '▶'); paint(); });
  paint();
});

// Wholesale bag planner.
document.querySelectorAll<HTMLFormElement>('[data-planner]').forEach(planner => {
  const bagsEl = planner.querySelector<HTMLElement>('[data-planner-bags]')!; const totalEl = planner.querySelector<HTMLElement>('[data-planner-total]')!;
  const link = planner.querySelector<HTMLAnchorElement>('[data-planner-link]')!;
  const nf = new Intl.NumberFormat(locale === 'ta' ? 'ta-IN' : 'en-IN');
  const update = () => {
    const amount = Number((planner.elements.namedItem('amount') as HTMLInputElement).value);
    const unit = (planner.elements.namedItem('unit') as HTMLSelectElement).value as 'kg' | 'tonnes';
    const chosen = planner.querySelector<HTMLInputElement>('input[name=product]:checked')!;
    const { bags, totalKg } = bagsFor(amount, unit, Number(chosen.dataset.kg));
    bagsEl.textContent = nf.format(bags); totalEl.textContent = `${nf.format(totalKg)} kg`;
    const url = new URL(planner.dataset.contact!, location.origin);
    url.searchParams.set('product', chosen.value);
    if (bags > 0) { url.searchParams.set('quantity', String(bags)); url.searchParams.set('unit', 'bags'); }
    link.href = url.pathname + url.search;
  };
  planner.addEventListener('input', update); planner.addEventListener('submit', event => event.preventDefault());
  update();
});
