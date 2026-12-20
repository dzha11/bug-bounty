import { createTestApp, type TestApp } from './helpers.js';

let t: TestApp;
let doc: {
  paths: Record<string, Record<string, Record<string, any>>>;
  components: { securitySchemes: Record<string, unknown> };
};

beforeAll(async () => {
  t = await createTestApp();
  doc = (await t.http().get('/api/docs-json').expect(200)).body;
});
afterAll(async () => {
  await t.close();
});

describe('OpenAPI / Swagger UI', () => {
  it('serves the Swagger UI page', async () => {
    const res = await t.http().get('/api/docs').expect(200);
    expect(res.text).toContain('swagger-ui');
  });

  it('documents the auth and users endpoints', () => {
    expect(Object.keys(doc.paths)).toEqual(
      expect.arrayContaining([
        '/api/auth/register',
        '/api/auth/login',
        '/api/auth/login/2fa',
        '/api/auth/me',
        '/api/users',
        '/api/users/{id}/roles',
      ]),
    );
  });

  it('generates request bodies from the zod validation schemas', () => {
    const schema =
      doc.paths['/api/auth/register'].post.requestBody.content[
        'application/json'
      ].schema;
    expect(schema.required).toEqual(
      expect.arrayContaining(['fullName', 'iin', 'phone', 'email', 'password']),
    );
    expect(schema.properties.iin.example).toBe('990101300122');
  });

  it('marks protected endpoints with the bearer lock and their permissions', () => {
    expect(doc.components.securitySchemes['access-token']).toBeDefined();
    const me = doc.paths['/api/auth/me'].get;
    expect(me.security).toEqual([{ 'access-token': [] }]);
    expect(me.description).toContain('profile:read:own');

    const login = doc.paths['/api/auth/login'].post;
    expect(login.security).toBeUndefined();
  });

  it('documents query parameters of the user list', () => {
    const names = doc.paths['/api/users'].get.parameters.map(
      (p: { name: string }) => p.name,
    );
    expect(names).toEqual(expect.arrayContaining(['limit', 'offset', 'role']));
  });
});
