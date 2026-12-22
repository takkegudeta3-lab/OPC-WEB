import "dotenv/config";
import { prisma } from "./backend/db.js";

const branchPermissions = [
  { code: "branchContent.read", module: "branchContent", description: "View branch page content" },
  { code: "branchContent.update", module: "branchContent", description: "Edit own branch page content" },
  { code: "branchContent.submit", module: "branchContent", description: "Submit branch content for headquarters review" }
];

const hqPermissions = [
  { code: "branchContent.review", module: "branchContent", description: "Review branch page content" },
  { code: "branchContent.publish", module: "branchContent", description: "Publish approved branch page content" }
];

async function main() {
  await prisma.$transaction(async (tx) => {
    const branchAdmin = await tx.role.findUnique({
      where: { code: "BRANCH_ADMIN" },
      select: { id: true, scope: true, isActive: true }
    });
    const systemAdmin = await tx.role.findUnique({
      where: { code: "SYSTEM_ADMIN" },
      select: { id: true, scope: true, isSystemRole: true, isActive: true }
    });

    if (!branchAdmin || branchAdmin.scope !== "BRANCH" || !branchAdmin.isActive) {
      throw new Error("BRANCH_ADMIN validation failed.");
    }
    if (!systemAdmin || systemAdmin.scope !== "GLOBAL" ||
        !systemAdmin.isSystemRole || !systemAdmin.isActive) {
      throw new Error("SYSTEM_ADMIN validation failed.");
    }

    const branchCodes = branchPermissions.map((item) => item.code);
    const hqCodes = hqPermissions.map((item) => item.code);
    const allCodes = [...branchCodes, ...hqCodes];

    const existingRoles = await tx.role.findMany({
      where: { permissions: { some: { permission: { code: { in: allCodes } } } } },
      select: {
        id: true,
        code: true,
        scope: true,
        permissions: {
          where: { permission: { code: { in: allCodes } } },
          select: { permission: { select: { code: true } } }
        }
      }
    });

    for (const role of existingRoles) {
      for (const item of role.permissions) {
        const code = item.permission.code;
        const allowedRole =
          branchCodes.includes(code) ? "BRANCH_ADMIN" : "SYSTEM_ADMIN";
        if (role.code !== allowedRole) {
          throw new Error(
            `Conflict: ${code} is already assigned to ${role.code}. No changes made.`
          );
        }
      }
    }

    for (const [role, permissions] of [
      [branchAdmin, branchPermissions],
      [systemAdmin, hqPermissions]
    ]) {
      for (const item of permissions) {
        const permission = await tx.permission.upsert({
          where: { code: item.code },
          update: { module: item.module, description: item.description },
          create: item
        });
        await tx.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: permission.id
            }
          },
          update: {},
          create: { roleId: role.id, permissionId: permission.id }
        });
      }
    }
  });

  const verification = await prisma.role.findMany({
    where: { code: { in: ["BRANCH_ADMIN", "SYSTEM_ADMIN"] } },
    select: {
      code: true,
      scope: true,
      permissions: {
        where: { permission: { code: { startsWith: "branchContent." } } },
        select: { permission: { select: { code: true } } }
      }
    }
  });
  console.log("Branch content permission setup verified:");
  console.log(JSON.stringify(verification, null, 2));
}

main()
  .catch((error) => {
    console.error("Branch content permission setup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
