const test = require('node:test');
const request = require('supertest');
const app = require('../src/index');

test('GET /health should return status ok', async () => {
    await request(app)
        .get('/health')
        .expect(200)
        .expect({ status: 'ok' });
});