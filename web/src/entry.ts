// What the page loads first: the map home (src/home, no 3D game code until a place is picked), or the game straight away
// for a link to a spot in Goa. index.html decides which (window.VG_HOME) before anything is fetched.
if ((window as unknown as { VG_HOME?: boolean }).VG_HOME) void import('./home/home');
else void import('./main');
