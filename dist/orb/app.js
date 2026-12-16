(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const sourceLabels = { orb: 'Orb', healthscape: 'Healthscape', instagram: 'Instagram', facebook: 'Facebook', google: 'Google' };
  const source = sourceLabels[params.get('utm_source')?.toLowerCase()];
  const sourceNote = source ? ` I came from ${source}.` : '';

  document.querySelectorAll('[data-orb-chat]').forEach((link) => {
    const url = new URL(link.href);
    if (sourceNote) url.searchParams.set('text', url.searchParams.get('text') + sourceNote);
    link.href = url.href;
  });
  document.querySelectorAll('a[href^="/"]').forEach((link) => {
    const url = new URL(link.href, location.origin);
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach((key) => {
      const value = params.get(key);
      if (value && value.length <= 120) url.searchParams.set(key, value);
    });
    link.href = url.pathname + url.search + url.hash;
  });

  const form = document.querySelector('.ob-question');
  const question = document.querySelector('#orb-question');
  const error = document.querySelector('#question-error');
  const clearError = () => {
    question.setCustomValidity('');
    question.removeAttribute('aria-invalid');
    error.hidden = true;
    error.textContent = '';
  };
  question.addEventListener('input', clearError);
  form.addEventListener('submit', (event) => {
    if (!question.value.trim()) {
      event.preventDefault();
      error.textContent = 'Add your question to continue.';
      error.hidden = false;
      question.setAttribute('aria-invalid', 'true');
      question.focus();
    }
  });
  // The browser opens a WhatsApp draft. The visitor reviews and sends it there.
  // No question is stored or sent to the website's server.
  form.addEventListener('formdata', (event) => {
    event.formData.set('text', question.value.trim() + sourceNote);
  });
  document.querySelector('.ob-prompts').hidden = false;
  document.querySelectorAll('[data-question]').forEach((button) => {
    button.addEventListener('click', () => {
      question.value = button.dataset.question;
      clearError();
      question.focus({ preventScroll: true });
    });
  });
})();
