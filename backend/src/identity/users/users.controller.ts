import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiZodBody, ApiZodQuery } from '../../common/openapi/zod-openapi.js';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe.js';
import {
  blockUserSchema,
  createStaffUserSchema,
  listUsersQuerySchema,
  setRolesSchema,
  type BlockUserDto,
  type CreateStaffUserDto,
  type ListUsersQuery,
  type SetRolesDto,
} from '../auth/auth.schemas.js';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../authorization/decorators.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @ApiOperation({ summary: 'List users (admin)' })
  @ApiZodQuery(listUsersQuerySchema)
  @RequirePermissions('users:read')
  @Get()
  list(
    @Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery,
  ) {
    return this.users.list(query);
  }

  @ApiOperation({ summary: 'Get one user (admin)' })
  @RequirePermissions('users:read')
  @Get(':id')
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.users.get(id);
  }

  @ApiOperation({ summary: 'Invite a staff member (admin)' })
  @ApiZodBody(createStaffUserSchema)
  @RequirePermissions('users:create')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(createStaffUserSchema)) dto: CreateStaffUserDto,
  ) {
    return this.users.createStaff(actor, dto);
  }

  @ApiOperation({ summary: 'Replace the roles of a user (admin)' })
  @ApiZodBody(setRolesSchema)
  @RequirePermissions('users:roles:assign')
  @Put(':id/roles')
  setRoles(
    @CurrentUser() actor: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(setRolesSchema)) dto: SetRolesDto,
  ) {
    return this.users.setRoles(actor, id, dto.roles);
  }

  @ApiOperation({ summary: 'Block a user with a reason (admin)' })
  @ApiZodBody(blockUserSchema)
  @RequirePermissions('users:block')
  @Post(':id/block')
  @HttpCode(HttpStatus.OK)
  block(
    @CurrentUser() actor: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(blockUserSchema)) dto: BlockUserDto,
  ) {
    return this.users.block(actor, id, dto);
  }

  @ApiOperation({ summary: 'Unblock a user (admin)' })
  @RequirePermissions('users:block')
  @Post(':id/unblock')
  @HttpCode(HttpStatus.OK)
  unblock(
    @CurrentUser() actor: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.users.unblock(actor, id);
  }
}
