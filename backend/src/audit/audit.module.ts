import { Global, Module } from '@nestjs/common';
import { AuditController } from './audit.controller.js';
import { AuditLog } from './audit-log.service.js';

/**
 * Hash-chained, append-only audit log (FR-29, NFR-03). Global, so every module can record
 * events: identity today; reports, payments and appeals later.
 */
@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditLog],
  exports: [AuditLog],
})
export class AuditModule {}
