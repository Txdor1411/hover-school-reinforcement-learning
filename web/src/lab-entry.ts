const query = new URLSearchParams(location.search);
const space = query.get('space');
if (
  space ||
  query.get('mode') === 'lab' ||
  ['#lab', '#log', '#training'].includes(location.hash)
) {
  const page =
    space === 'fjord' && query.get('mode') !== 'lab'
      ? './fjord.html'
      : './lab.html';
  const next = new URL(page, location.href);
  if (page === './lab.html') next.search = location.search;
  next.hash = location.hash;
  location.replace(next);
} else {
  void import('./welcome');
}
