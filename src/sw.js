self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('accountable-'))await caches.delete(name);await self.clients.claim();})()));
// Always use the network. Never cache HTML, JavaScript, styles, documents or financial data.
self.addEventListener('fetch',()=>{});