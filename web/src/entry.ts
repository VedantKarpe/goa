// What the page loads first: the map home (src/home, no 3D game code at all) for ?home=map and ?place= links, else the
// game as always. index.html decides which (window.VG_HOME) before anything is fetched. ?home=maplibre: the trial map
// home drawn with MapLibre GL JS (src/home/mlhome.ts).
if ((window as unknown as { VG_HOME?: boolean }).VG_HOME) void (new URLSearchParams(location.search).get('home') === 'maplibre' ? import('./home/mlhome') : import('./home/home'));
else void import('./main');
