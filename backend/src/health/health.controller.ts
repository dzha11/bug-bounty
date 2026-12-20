import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../identity/authorization/decorators.js';

export interface HealthStatus {
    status: 'ok';
    service: string;
}

/** Simple liveness check: GET /api/health */
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
    @Get()
    check(): HealthStatus {
        return { status: 'ok', service: 'cyberhunt-backend' };
    }
}
