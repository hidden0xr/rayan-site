(() => {
  const track = document.querySelector('#track');
  const contact = document.querySelector('#contact');
  if (!track || !contact) return;
  const labelStations = () => {
    for (const station of track.querySelectorAll('button[data-s]')) {
      const label = station.querySelector('b')?.textContent.trim();
      if (label) station.setAttribute('aria-label', label);
    }
  };
  new MutationObserver(labelStations).observe(track, { childList: true });
  labelStations();
  track.addEventListener('click', event => {
    if (!event.target.closest('button[data-s="end"]')) return;
    event.stopImmediatePropagation();
    const heading = contact.querySelector('h2');
    history.pushState(null, '', '#contact');
    contact.scrollIntoView();
    heading?.focus({ preventScroll: true });
  }, true);
})();
