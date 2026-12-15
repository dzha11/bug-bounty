import { HealthController } from './health.controller.js';

describe('HealthController', () => {
    it('reports that the service is up', () => {
        expect(new HealthController().check()).toEqual({
            status: 'ok',
            service: 'cyberhunt-backend',
        });
    });
});
