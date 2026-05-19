/* NovaCine \u00d7 Rave \u2014 Cloudflare Worker proxy
   v5.6.0
   
   QU\u00c9 HACE:
   Recibe URLs de rave-peliculas.lat y las sirve quitando los headers
   X-Frame-Options y Content-Security-Policy que bloquean el embedding.
   Solo permite URLs de ese dominio espec\u00edfico (no es un proxy abierto).
   
   C\u00d3MO DESPLEGARLO:
   1. Copia este c\u00f3digo en tu worker existente (novacine.magamod300.workers.dev)
      O crea uno nuevo en https://dash.cloudflare.com \u2192 Workers & Pages \u2192 Create
   2. Pega este c\u00f3digo entero (o int\u00e9gralo con tu Worker actual usando el bloque /proxy)
   3. Deploy
   4. En NovaCine, el campo localStorage 'nc_rave_proxy' ya apunta a:
      https://novacine.magamod300.workers.dev/proxy?url=
   
   Si tu Worker tiene OTRO dominio, cambia el valor en consola del navegador:
      localStorage.setItem('nc_rave_proxy', 'https://TU-WORKER.workers.dev/proxy?url=')
*/

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    /* Endpoint: /proxy?url=<URL_DE_RAVE> */
    if (url.pathname === '/proxy') {
      const targetUrl = url.searchParams.get('url');

      if (!targetUrl) {
        return new Response('Falta par\u00e1metro url', { status: 400 });
      }

      /* Whitelist: SOLO rave-peliculas.lat \u2014 protege contra proxy abierto */
      if (!targetUrl.startsWith('https://www.rave-peliculas.lat/') &&
          !targetUrl.startsWith('https://rave-peliculas.lat/')) {
        return new Response('Dominio no permitido', { status: 403 });
      }

      try {
        const res = await fetch(targetUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
          redirect: 'follow',
        });

        /* Reescribir headers \u2014 quitar bloqueos de embedding */
        const newHeaders = new Headers(res.headers);
        newHeaders.delete('X-Frame-Options');
        newHeaders.delete('Content-Security-Policy');
        newHeaders.delete('Content-Security-Policy-Report-Only');
        newHeaders.set('Access-Control-Allow-Origin', '*');
        /* No cachear para que recargas siempre muestren el contenido actual */
        newHeaders.set('Cache-Control', 'no-store');

        /* Si es HTML, inyectar <base> para que rutas relativas funcionen */
        const ct = (res.headers.get('content-type')||'').toLowerCase();
        if (ct.includes('text/html')) {
          const text = await res.text();
          const baseUrl = new URL(targetUrl).origin + '/';
          /* Inyectar <base href="..."> antes de </head> */
          const modified = text.replace(
            /<head([^>]*)>/i,
            `<head$1><base href="${baseUrl}">`
          );
          return new Response(modified, { status: res.status, headers: newHeaders });
        }

        return new Response(res.body, { status: res.status, headers: newHeaders });
      } catch (e) {
        return new Response('Error fetching: ' + e.message, { status: 502 });
      }
    }

    /* Cualquier otra ruta \u2014 mensaje informativo */
    return new Response(
      'NovaCine Worker \u00b7 Use /proxy?url=https://www.rave-peliculas.lat/...',
      { status: 200, headers: { 'Content-Type': 'text/plain;charset=utf-8' } }
    );
  },
};
