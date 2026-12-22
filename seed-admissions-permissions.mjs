import "dotenv/config";
import { prisma } from "./backend/db.js";

const permissions = [
  { code: "admissions.read", module: "admissions", description: "View admissions publication settings" },
  { code: "admissions.update", module: "admissions", description: "Edit admissions draft content" },
  { code: "admissions.publish", module: "admissions", description: "Publish and unpublish admissions content" }
];

async function main() {
  await prisma.$transaction(async (tx) => {
    const admin = await tx.role.findUnique({
      where: { code: "SYSTEM_ADMIN" },
      select: { id: true, scope: true, isSystemRole: true, isActive: true }
    });

    if (!admin || admin.scope !== "GLOBAL" || !admin.isSystemRole || !admin.isActive) {
      throw new Error("SYSTEM_ADMIN validation failed. No permission changes made.");
    }

    const codes = permissions.map((item) => item.code);
    const assigned = await tx.role.findMany({
      where: { permissions: { some: { permission: { code: { in: codes } } } } },
      select: { code: true, permissions: {
        where: { permission: { code: { in: codes } } },
        select: { permission: { select: { code: true } } }
      } }
    });

    for (const role of assigned) {
      if (role.code !== "SYSTEM_ADMIN") {
        throw new Error(`Conflict: admissions permission assigned to ${role.code}. No changes made.`);
      }
    }

    for (const item of permissions) {
      const permission = await tx.permission.upsert({
        where: { code: item.code },
        update: { module: item.module, description: item.description },
        create: item
      });
      await tx.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: admin.id, permissionId: permission.id } },
        update: {},
        create: { roleId: admin.id, permissionId: permission.id }
      });
    }
  });

  console.log("Admissions permission setup completed.");
}

main()
  .catch((error) => {
    console.error("Admissions permission setup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
