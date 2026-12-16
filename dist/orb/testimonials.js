(() => {
  const track = document.querySelector('#testimonial-track');
  if (!track) return;

  const cards = [...track.children];
  if (!cards.length) return;

  const previous = document.querySelector('[data-testimonial-prev]');
  const next = document.querySelector('[data-testimonial-next]');
  const navigation = document.querySelector('.testimonial-navigation');
  const status = document.querySelector('.testimonial-status');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let activePoint = 0;
  let scrollFrame;

  const positions = () => {
    const maximum = Math.max(0, track.scrollWidth - track.clientWidth);
    const start = cards[0].offsetLeft;
    return cards.map((card) => Math.min(maximum, card.offsetLeft - start));
  };

  const syncTestimonials = () => {
    const cardPositions = positions();
    const scrollPoints = [...new Set(cardPositions)];
    activePoint = scrollPoints.reduce((best, point, index) => (
      Math.abs(point - track.scrollLeft) < Math.abs(scrollPoints[best] - track.scrollLeft) ? index : best
    ), 0);
    const cardIndex = cardPositions.reduce((best, point, index) => (
      Math.abs(point - track.scrollLeft) <= Math.abs(cardPositions[best] - track.scrollLeft) ? index : best
    ), 0);
    if (navigation) navigation.hidden = track.scrollWidth <= track.clientWidth + 1;
    if (previous) previous.disabled = track.scrollLeft <= 1;
    if (next) next.disabled = track.scrollLeft >= track.scrollWidth - track.clientWidth - 1;
    if (status) status.textContent = `${cardIndex + 1} / ${cards.length}`;
  };

  const goToTestimonial = (index, keyboard = false) => {
    const scrollPoints = [...new Set(positions())];
    const target = Math.max(0, Math.min(scrollPoints.length - 1, index));
    track.scrollTo({
      left: scrollPoints[target],
      behavior: keyboard || reducedMotion.matches ? 'instant' : 'smooth'
    });
  };

  previous?.addEventListener('click', () => goToTestimonial(activePoint - 1));
  next?.addEventListener('click', () => goToTestimonial(activePoint + 1));
  track.addEventListener('keydown', (event) => {
    let target;
    if (event.key === 'Home') target = 0;
    if (event.key === 'End') target = cards.length - 1;
    if (event.key === 'ArrowLeft') target = activePoint - 1;
    if (event.key === 'ArrowRight') target = activePoint + 1;
    if (target === undefined) return;
    event.preventDefault();
    goToTestimonial(target, true);
  });
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(syncTestimonials);
  }, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(syncTestimonials).observe(track);
  else window.addEventListener('resize', syncTestimonials, { passive: true });
  syncTestimonials();

  const dialog = document.querySelector('#testimonial-dialog');
  const player = document.querySelector('#testimonial-player');
  const externalLink = document.querySelector('#testimonial-external');
  if (!dialog || !player || typeof dialog.showModal !== 'function') return;

  let trigger;
  track.querySelectorAll('[data-testimonial-video]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const videoId = link.dataset.testimonialVideo;
      if (!/^\d+$/.test(videoId)) return;
      event.preventDefault();
      trigger = link;
      player.title = `Cureocity member testimonial ${link.dataset.testimonialNumber}`;
      player.src = `https://player.vimeo.com/video/${videoId}?autoplay=1&dnt=1&title=0&byline=0&portrait=0`;
      if (externalLink) externalLink.href = link.href;
      dialog.showModal();
    });
  });
  dialog.querySelector('[data-close-testimonial]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    player.src = 'about:blank';
    trigger?.focus({ preventScroll: true });
  });
})();
