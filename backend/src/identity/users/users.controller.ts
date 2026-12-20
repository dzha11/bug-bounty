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

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @RequirePermissions('users:read')
  @Get()
  list(
    @Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery,
  ) {
    return this.users.list(query);
  }

  @RequirePermissions('users:read')
  @Get(':id')
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.users.get(id);
  }

  @RequirePermissions('users:create')
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodValidationPipe(createStaffUserSchema)) dto: CreateStaffUserDto,
  ) {
    return this.users.createStaff(actor, dto);
  }

  @RequirePermissions('users:roles:assign')
  @Put(':id/roles')
  setRoles(
    @CurrentUser() actor: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(setRolesSchema)) dto: SetRolesDto,
  ) {
    return this.users.setRoles(actor, id, dto.roles);
  }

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
