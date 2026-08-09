import type { RoleDto } from '@rms/shared-types';

import type { RoleRepository } from '@/repositories/user.repository';

export interface RoleServiceDependencies {
  readonly roles: RoleRepository;
}

/**
 * Roles, read-only this sprint.
 *
 * User Management needs a role dropdown, not a role editor: the five system
 * roles are seed-defined (sprint-3a-design.md §5.4, §9), and a custom
 * role/permission editor is an explicit non-goal (§11). `list()` is the whole
 * surface; it exists so `UserService` and the future user screen resolve role
 * names against the same source. Kept beside `UserService` because both read
 * from the `user.repository` port group.
 */
export interface RoleService {
  list(): readonly RoleDto[];
}

export function createRoleService(dependencies: RoleServiceDependencies): RoleService {
  return {
    list(): readonly RoleDto[] {
      return dependencies.roles.findAll().map((role) => role.toDto());
    },
  };
}
