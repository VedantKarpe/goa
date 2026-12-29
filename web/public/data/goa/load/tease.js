// Pictures of the realistic ride behind a loading screen: <div id="tease">. One at a time, the next only fetched when its turn comes,
// so the loading itself never waits for them. All taken in the game.
// data-set="streets": places to ride. Otherwise the story of the first quest, in order (data-from: the scene to open on).
(function () {
  var el = document.getElementById('tease'); if (!el) return;
  var streets = el.dataset.set === 'streets', words = streets ? ['18th June Road', 'Fontainhas', 'Church Square', 'Miramar', 'Monsoon night in Panjim']
    : ['Late night on the Atal Setu, going home to Panjim', 'Headlights in your mirrors', 'Let him pass, or race him?', 'Escape the drunk driver\nComing soon'];
  var tall = innerHeight > innerWidth ? 'p' : '', n = streets ? Math.floor(Math.random() * words.length) : +(el.dataset.from || 0), on = null, cap = document.createElement('span'); el.appendChild(cap); if (!streets) el.classList.add('story');
  function next() {
    if (!el.isConnected || getComputedStyle(el).opacity === '0') return void setTimeout(next, 1000);
    var k = n++ % words.length, im = new Image(); im.decoding = 'async'; im.fetchPriority = 'low'; im.alt = '';
    im.onload = function () { el.insertBefore(im, cap); im.getBoundingClientRect(); im.className = 'on'; setTimeout(function () { cap.textContent = words[k]; cap.classList.toggle('end', !streets && k === 3); }, on ? 500 : 0); var old = on; on = im; if (old) setTimeout(function () { old.remove(); }, 1500); setTimeout(next, 3600); };
    im.onerror = function () { setTimeout(next, 3600); }; im.src = '/data/goa/load/' + (streets ? 'ride-' : 'story-') + (k + 1) + tall + '.webp';
  }
  next();
})();
