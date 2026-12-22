import "dotenv/config";
import { prisma } from "./backend/db.js";

try {
  const [
    permissionCount,
    roles,
    rolePermissionLinks,
    userCount,
    userRoleAssignments,
    auditLogCount
  ] = await Promise.all([
    prisma.permission.count(),
    prisma.role.findMany({
      orderBy: { code: "asc" },
      select: {
        code: true,
        scope: true,
        isSystemRole: true,
        isActive: true,
        _count: { select: { permissions: true } }
      }
    }),
    prisma.rolePermission.count(),
    prisma.user.count(),
    prisma.userRole.count(),
    prisma.auditLog.count()
  ]);

  console.log(JSON.stringify({
    permissionCount,
    roles: roles.map(role => ({
      code: role.code,
      scope: role.scope,
      isSystemRole: role.isSystemRole,
      isActive: role.isActive,
      permissionCount: role._count.permissions
    })),
    rolePermissionLinks,
    userCount,
    userRoleAssignments,
    auditLogCount
  }, null, 2));
} catch (error) {
  console.error("Verification failed:", error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
