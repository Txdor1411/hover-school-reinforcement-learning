// Old Fjord Deck preview bookmarks now open the flyable level directly.
const query = new URLSearchParams(location.search);
if (query.get('space') === 'fjord' && query.get('mode') !== 'lab') {
  location.replace(new URL('./fjord.html', location.href));
} else {
  void import('./main');
}
