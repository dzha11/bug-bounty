import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiZodQuery } from '../common/openapi/zod-openapi.js';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe.js';
import { RequirePermissions } from '../identity/authorization/decorators.js';
import { listAuditQuerySchema, type ListAuditQuery } from './audit.schemas.js';
import { AuditLog } from './audit-log.service.js';

@ApiTags('audit')
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditLog) {}

  @ApiOperation({
    summary: 'Audit events, newest first (admin)',
    description:
      'Cursor paging: pass the smallest `seq` of a page as `before` to get the next page.',
  })
  @ApiZodQuery(listAuditQuerySchema)
  @RequirePermissions('audit:read')
  @Get()
  async list(
    @Query(new ZodValidationPipe(listAuditQuerySchema)) query: ListAuditQuery,
  ) {
    const items = await this.audit.list(query);
    return {
      items,
      nextBefore:
        items.length === query.limit ? items[items.length - 1].seq : null,
    };
  }

  @ApiOperation({
    summary: 'Verify the audit hash chain (admin)',
    description:
      'Recomputes the SHA-256 chain from the first event (NFR-03 AC1). `valid: false` names ' +
      'the first event that was changed, removed or inserted. Keep `lastHash` somewhere ' +
      'outside the database (e.g. in a report): it proves later that nothing before it changed.',
  })
  @RequirePermissions('audit:verify')
  @Get('verify')
  verify() {
    return this.audit.verify();
  }
}
