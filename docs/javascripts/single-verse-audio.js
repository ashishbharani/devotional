(() => {
  const group = document.querySelector('[data-reader-book="bhagavad-gita"]');
  if (!group) return;
  const players = [...group.querySelectorAll('[data-verse-recording]')];
  for (const player of players) {
    const article = player.closest('article');
    const plain = player.closest('details');
    const clear = () => article?.removeAttribute('data-verse-playing');
    player.addEventListener('play', () => {
      for (const other of players) if (other !== player) other.pause();
      article?.setAttribute('data-verse-playing', '');
    });
    player.addEventListener('pause', clear);
    player.addEventListener('ended', clear);
    plain?.addEventListener('toggle', () => { if (!plain.open) player.pause(); });
  }
})();
