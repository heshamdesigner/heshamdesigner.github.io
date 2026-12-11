/* Where the dashboard publishes to. Change these only if the repo moves. */
window.ADMIN_CONFIG = {
  // GitHub OAuth App "Hesham Designer Dashboard" (public client id, not a secret)
  clientId: 'Ov23liLkseOqjDEw84Wf',
  scope: 'public_repo',
  // Set to the relay base URL once the worker is live, e.g. https://hesham-oauth.<acct>.workers.dev
  oauthBase: 'https://hesham-oauth.heshamhany2007.workers.dev',
  apiBase: 'https://api.github.com',
  owner: 'heshamdesigner',
  repo: 'heshamdesigner.github.io',
  branch: 'main',
  siteUrl: 'https://heshamdesigner.github.io/'
};
