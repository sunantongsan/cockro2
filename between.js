// Resume older clients that followed the former break-page URL.
const gameURL = new URL(location.href);
gameURL.pathname = '/';
location.replace(gameURL);
