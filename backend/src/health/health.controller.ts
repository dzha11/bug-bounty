import { Controller, Get } from '@nestjs/common';

export interface HealthStatus {
    status: 'ok';
    service: string;
}

/** Simple liveness check: GET /api/health */
@Controller('health')
export class HealthController {
    @Get()
    check(): HealthStatus {
        return { status: 'ok', service: 'cyberhunt-backend' };
    }
}
