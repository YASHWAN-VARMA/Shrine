'use strict';

// The browser may call the API from the configured client origin, and also from whatever
// host is serving the built client. The second case is what keeps a single-service
// deployment working when CLIENT_ORIGIN is stale, so it is worth pinning down.
const { app, request } = require('./helpers/api');

describe('cors', () => {
  it('allows the origin of the host that is serving the request', async () => {
    const response = await request(app)
      .get('/health')
      .set('Host', 'shrine-yinf.onrender.com')
      .set('Origin', 'https://shrine-yinf.onrender.com');
    expect(response.headers['access-control-allow-origin']).toBe('https://shrine-yinf.onrender.com');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('still refuses an unrelated origin', async () => {
    const response = await request(app)
      .get('/health')
      .set('Host', 'shrine-yinf.onrender.com')
      .set('Origin', 'https://elsewhere.example');
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('allows requests with no origin, such as curl or a server-side call', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
  });
});
