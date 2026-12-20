import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../identity/authorization/decorators.js';

export interface HealthStatus {
    status: 'ok';
    service: string;
}

/** Simple liveness check: GET /api/health */
@ApiTags('health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
    @ApiOperation({ summary: 'Liveness check' })
    @Get()
    check(): HealthStatus {
        return { status: 'ok', service: 'cyberhunt-backend' };
    }
}
