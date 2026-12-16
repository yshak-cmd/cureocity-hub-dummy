(() => {
  'use strict';
  document.documentElement.classList.add('enhanced');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.querySelector('.hero');
  const slides = [...document.querySelectorAll('[data-hero-slide]')];
  const dots = [...document.querySelectorAll('[data-hero-index]')];
  const pauseButton = document.querySelector('[data-hero-pause]');
  let current = 0;
  let timer;
  let paused = reducedMotion.matches;
  let inView = true;
  let hovered = false;

  const updatePlayback = () => {
    clearTimeout(timer);
    const shouldPlay = !paused && !hovered && inView && !document.hidden;
    pauseButton.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
    pauseButton.querySelector('.pause-icon').toggleAttribute('hidden', paused);
    pauseButton.querySelector('.play-icon').toggleAttribute('hidden', !paused);
    document.querySelector('#hero-slides').setAttribute('aria-live', shouldPlay ? 'off' : 'polite');
    if (shouldPlay) timer = setTimeout(() => showSlide(current + 1), 8000);
  };
  const showSlide = (index, userInitiated = false) => {
    current = (index + slides.length) % slides.length;
    if (userInitiated) paused = true;
    slides.forEach((slide, i) => {
      const active = i === current;
      slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', String(!active));
      slide.inert = !active;
      dots[i].toggleAttribute('aria-current', active);
      if (active) dots[i].setAttribute('aria-current', 'true');
    });
    updatePlayback();
  };
  document.querySelector('.hero-controls').hidden = false;
  dots.forEach((dot, i) => dot.addEventListener('click', () => showSlide(i, true)));
  document.querySelector('[data-hero-prev]').addEventListener('click', () => showSlide(current - 1, true));
  document.querySelector('[data-hero-next]').addEventListener('click', () => showSlide(current + 1, true));
  pauseButton.addEventListener('click', () => { paused = !paused; updatePlayback(); });
  hero.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    showSlide(event.key === 'Home' ? 0 : event.key === 'End' ? slides.length - 1 : current + (event.key === 'ArrowRight' ? 1 : -1), true);
    // Keep focus on a visible control when the focused slide becomes inactive.
    if (event.target.closest('[data-hero-slide]')) dots[current].focus();
  });
  hero.addEventListener('focusin', (event) => {
    if (event.target !== pauseButton) { paused = true; updatePlayback(); }
  });
  hero.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') { hovered = true; updatePlayback(); } });
  hero.addEventListener('pointerleave', () => { hovered = false; updatePlayback(); });
  document.addEventListener('visibilitychange', updatePlayback);
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) paused = true; updatePlayback(); });
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; updatePlayback(); }, { threshold: 0.15 }).observe(hero);
  let touchStart;
  hero.addEventListener('touchstart', (event) => { const touch = event.touches[0]; touchStart = { x: touch.clientX, y: touch.clientY }; }, { passive: true });
  hero.addEventListener('touchend', (event) => {
    if (!touchStart || event.target.closest('button, a')) return;
    const touch = event.changedTouches[0];
    const x = touch.clientX - touchStart.x;
    const y = touch.clientY - touchStart.y;
    if (Math.abs(x) > 65 && Math.abs(x) > Math.abs(y) * 1.6) showSlide(current + (x < 0 ? 1 : -1), true);
    touchStart = undefined;
  }, { passive: true });
  showSlide(0);

  const contactNumber = '918921846821';
  const source = new URLSearchParams(location.search).get('utm_source');
  const sourceLabels = { orb: 'Orb', healthscape: 'Healthscape', instagram: 'Instagram', facebook: 'Facebook', google: 'Google' };
  const sourceNote = sourceLabels[source?.toLowerCase()] ? ` I came from ${sourceLabels[source.toLowerCase()]}.` : '';
  const enquiryUrl = (text) => `https://wa.me/${contactNumber}?text=${encodeURIComponent(text + sourceNote)}`;
  document.querySelectorAll('a[data-enquiry]').forEach((link) => {
    const url = new URL(link.href);
    link.href = enquiryUrl(url.searchParams.get('text'));
  });
  const membershipCta = document.querySelector('#membership-cta');
  const updatePlan = () => {
    const selected = document.querySelector('input[name="membership-plan"]:checked');
    const price = Number(selected.dataset.price).toLocaleString('en-IN');
    membershipCta.href = enquiryUrl(`Hi Cureocity, I'd like the ${selected.value}-month fitness membership at Rs ${price}.`);
    membershipCta.setAttribute('aria-label', `Get Membership: ${selected.value} months, Rs ${price}`);
  };
  document.querySelectorAll('input[name="membership-plan"]').forEach((radio) => {
    radio.disabled = false;
    radio.addEventListener('change', updatePlan);
  });
  updatePlan();

  const gallery = document.querySelector('#facility-gallery');
  const photos = [...gallery.children];
  const previous = document.querySelector('[data-gallery-prev]');
  const next = document.querySelector('[data-gallery-next]');
  const galleryStatus = document.querySelector('.gallery-status');
  let photoIndex = 0;
  let scrollFrame;
  const positions = () => {
    const max = gallery.scrollWidth - gallery.clientWidth;
    const start = photos[0].offsetLeft;
    return photos.map((photo) => Math.min(max, photo.offsetLeft - start));
  };
  const syncGallery = () => {
    const points = positions();
    photoIndex = points.reduce((best, point, i) => Math.abs(point - gallery.scrollLeft) < Math.abs(points[best] - gallery.scrollLeft) ? i : best, 0);
    previous.disabled = photoIndex === 0;
    next.disabled = photoIndex === photos.length - 1;
    galleryStatus.textContent = `${photoIndex + 1} / ${photos.length}`;
  };
  const goToPhoto = (index) => {
    const target = Math.max(0, Math.min(photos.length - 1, index));
    gallery.scrollTo({ left: positions()[target], behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  };
  previous.addEventListener('click', () => goToPhoto(photoIndex - 1));
  next.addEventListener('click', () => goToPhoto(photoIndex + 1));
  gallery.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    goToPhoto(event.key === 'Home' ? 0 : event.key === 'End' ? photos.length - 1 : photoIndex + (event.key === 'ArrowRight' ? 1 : -1));
  });
  gallery.addEventListener('scroll', () => { cancelAnimationFrame(scrollFrame); scrollFrame = requestAnimationFrame(syncGallery); }, { passive: true });
  new ResizeObserver(syncGallery).observe(gallery);
  document.querySelector('.gallery-controls').hidden = false;
  galleryStatus.hidden = false;
  syncGallery();

  const tourLink = document.querySelector('#tour-link');
  const tourDialog = document.querySelector('#tour-dialog');
  const tourVideo = tourDialog.querySelector('video');
  tourLink.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    tourDialog.showModal();
    tourVideo.play().catch(() => {});
  });
  tourDialog.querySelector('[data-close-tour]').addEventListener('click', () => tourDialog.close());
  tourDialog.addEventListener('click', (event) => {
    const bounds = tourDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) tourDialog.close();
  });
  tourDialog.addEventListener('close', () => { tourVideo.pause(); tourLink.focus({ preventScroll: true }); });

  const testimonialTrack = document.querySelector('#testimonial-track');
  const testimonialCards = [...testimonialTrack.children];
  const testimonialPrevious = document.querySelector('[data-testimonial-prev]');
  const testimonialNext = document.querySelector('[data-testimonial-next]');
  const testimonialNavigation = document.querySelector('.testimonial-navigation');
  const testimonialStatus = document.querySelector('.testimonial-status');
  let testimonialIndex = 0;
  let testimonialFrame;
  const testimonialPositions = () => {
    const maximum = testimonialTrack.scrollWidth - testimonialTrack.clientWidth;
    const start = testimonialCards[0].offsetLeft;
    return testimonialCards.map((card) => Math.min(maximum, card.offsetLeft - start));
  };
  const syncTestimonials = () => {
    const points = testimonialPositions();
    testimonialNavigation.hidden = testimonialTrack.scrollWidth <= testimonialTrack.clientWidth + 1;
    testimonialIndex = points.reduce((best, point, i) => Math.abs(point - testimonialTrack.scrollLeft) < Math.abs(points[best] - testimonialTrack.scrollLeft) ? i : best, 0);
    testimonialPrevious.disabled = testimonialTrack.scrollLeft <= 1;
    testimonialNext.disabled = testimonialTrack.scrollLeft >= testimonialTrack.scrollWidth - testimonialTrack.clientWidth - 1;
    testimonialStatus.textContent = `${testimonialIndex + 1} / ${testimonialCards.length}`;
  };
  const goToTestimonial = (index) => {
    const target = Math.max(0, Math.min(testimonialCards.length - 1, index));
    testimonialTrack.scrollTo({ left: testimonialPositions()[target], behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  };
  testimonialPrevious.addEventListener('click', () => goToTestimonial(testimonialIndex - 1));
  testimonialNext.addEventListener('click', () => goToTestimonial(testimonialIndex + 1));
  testimonialTrack.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    goToTestimonial(event.key === 'Home' ? 0 : event.key === 'End' ? testimonialCards.length - 1 : testimonialIndex + (event.key === 'ArrowRight' ? 1 : -1));
  });
  testimonialTrack.addEventListener('scroll', () => { cancelAnimationFrame(testimonialFrame); testimonialFrame = requestAnimationFrame(syncTestimonials); }, { passive: true });
  new ResizeObserver(syncTestimonials).observe(testimonialTrack);
  syncTestimonials();

  const testimonialDialog = document.querySelector('#testimonial-dialog');
  const testimonialPlayer = document.querySelector('#testimonial-player');
  let testimonialTrigger;
  document.querySelectorAll('[data-testimonial-video]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      testimonialTrigger = link;
      testimonialPlayer.title = `Cureocity member testimonial ${link.dataset.testimonialNumber}`;
      testimonialPlayer.src = `https://player.vimeo.com/video/${link.dataset.testimonialVideo}?autoplay=1&dnt=1&title=0&byline=0&portrait=0`;
      document.querySelector('#testimonial-external').href = link.href;
      testimonialDialog.showModal();
    });
  });
  testimonialDialog.querySelector('[data-close-testimonial]').addEventListener('click', () => testimonialDialog.close());
  testimonialDialog.addEventListener('click', (event) => {
    const bounds = testimonialDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) testimonialDialog.close();
  });
  testimonialDialog.addEventListener('close', () => {
    testimonialPlayer.src = 'about:blank';
    testimonialTrigger?.focus({ preventScroll: true });
  });

  const campaignParams = new URLSearchParams(location.search);
  document.querySelectorAll('a[href="/weight-loss/"], a[href="/orb/"]').forEach((link) => {
    const url = new URL(link.href, location.origin);
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach((key) => {
      const value = campaignParams.get(key);
      if (value && value.length <= 120) url.searchParams.set(key, value);
    });
    link.href = url.pathname + url.search + url.hash;
  });
})();
