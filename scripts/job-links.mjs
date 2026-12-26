/** Words to search on France Travail, which wants every one of them in the ad: a long search finds nothing there, a job title does. */
export function adWords(p) {
  const long = p.search.split(' ').length > 3 && !p.titles.some((t) => t.toLowerCase() === p.search.toLowerCase());
  return long ? p.titles[0] : p.search;
}
/** Prefilled job searches. ABG has no keyword parameter in its links: the reader types the title there. */
export function jobLinks(p) {
  const q = encodeURIComponent(p.search);
  const ft = encodeURIComponent(adWords(p));
  const links = [
    { name: 'APEC', url: `https://www.apec.fr/candidat/recherche-emploi.html/emploi?q=${q}` },
    { name: 'France Travail', url: `https://candidat.francetravail.fr/offres/recherche?motsCles=${ft}` },
    { name: 'Welcome to the Jungle', url: `https://www.welcometothejungle.com/fr/jobs?query=${q}` },
    { name: 'LinkedIn', url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=France` },
    { name: 'ABG', url: 'https://emploi.abg.asso.fr/fr/candidatOffres', abg: true },
  ];
  if (p.research) links.push({ name: 'EURAXESS', url: `https://euraxess.ec.europa.eu/jobs/search?f%5B0%5D=keywords%3A${q}` });
  return links;
}
