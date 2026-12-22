import "dotenv/config";
import { prisma } from "./backend/db.js";

const mediaPermissions = [
  { code: "media.create", module: "media", description: "Upload and create media items" },
  { code: "media.read", module: "media", description: "View and manage media items" },
  { code: "media.update", module: "media", description: "Update media metadata and ordering" },
  { code: "media.delete", module: "media", description: "Delete media items" },
  { code: "media.translate", module: "media", description: "Manage media translations" },
  { code: "media.review", module: "media", description: "Review and approve media items" },
  { code: "media.publish", module: "media", description: "Publish and unpublish media items" }
];

async function main() {
  await prisma.$transaction(async (tx) => {
    const systemAdmin = await tx.role.findUnique({
      where: { code: "SYSTEM_ADMIN" },
      select: {
        id: true,
        code: true,
        scope: true,
        isSystemRole: true,
        isActive: true
      }
    });

    if (
      !systemAdmin ||
      systemAdmin.scope !== "GLOBAL" ||
      systemAdmin.isSystemRole !== true ||
      systemAdmin.isActive !== true
    ) {
      throw new Error(
        "SYSTEM_ADMIN validation failed. No permission changes were made."
      );
    }

    const permissionCodes = mediaPermissions.map((item) => item.code);

    const branchRoles = await tx.role.findMany({
      where: { scope: "BRANCH" },
      select: {
        id: true,
        code: true,
        permissions: {
          where: {
            permission: {
              code: { in: permissionCodes }
            }
          },
          select: {
            permission: {
              select: { code: true }
            }
          }
        }
      }
    });

    const conflicts = branchRoles.filter(
      (role) => role.permissions.length > 0
    );

    if (conflicts.length > 0) {
      throw new Error(
        "Media permissions are already assigned to branch roles. Review those assignments before proceeding."
      );
    }

    for (const item of mediaPermissions) {
      const permission = await tx.permission.upsert({
        where: { code: item.code },
        update: {
          module: item.module,
          description: item.description
        },
        create: item
      });

      await tx.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: systemAdmin.id,
            permissionId: permission.id
          }
        },
        update: {},
        create: {
          roleId: systemAdmin.id,
          permissionId: permission.id
        }
      });
    }
  });

  const verification = await prisma.role.findUnique({
    where: { code: "SYSTEM_ADMIN" },
    select: {
      code: true,
      scope: true,
      permissions: {
        where: {
          permission: {
            code: { in: mediaPermissions.map((item) => item.code) }
          }
        },
        select: {
          permission: {
            select: { code: true }
          }
        }
      }
    }
  });

  const assignedCodes = verification?.permissions
    .map((item) => item.permission.code)
    .sort();

  const expectedCodes = mediaPermissions.map((item) => item.code).sort();

  if (
    verification?.scope !== "GLOBAL" ||
    JSON.stringify(assignedCodes) !== JSON.stringify(expectedCodes)
  ) {
    throw new Error("Media permission verification failed.");
  }

  console.log("Media permission verification passed.");
  console.log(JSON.stringify(verification, null, 2));
}

main()
  .catch((error) => {
    console.error("\nMedia permission setup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
