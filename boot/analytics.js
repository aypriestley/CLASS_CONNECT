// Vercel Web Analytics. Runs only on the deployed https site, never on localhost.
// Turn on "Web Analytics" in the Vercel dashboard for data to appear.
(function () {
  var h = location.hostname;
  if (location.protocol !== 'https:' || h === 'localhost' || h === '127.0.0.1') return;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  var s = document.createElement('script');
  s.defer = true; s.src = '/_vercel/insights/script.js';
  document.head.appendChild(s);
})();
