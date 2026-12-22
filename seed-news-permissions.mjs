import "dotenv/config";
import { prisma } from "./backend/db.js";

const newsPermissions = [
  {
    code: "news.create",
    module: "news",
    description: "Create news articles"
  },
  {
    code: "news.read",
    module: "news",
    description: "View and read news articles"
  },
  {
    code: "news.update",
    module: "news",
    description: "Update news articles and translations"
  },
  {
    code: "news.delete",
    module: "news",
    description: "Delete or archive news articles"
  },
  {
    code: "news.translate",
    module: "news",
    description: "Generate and manage news translations"
  },
  {
    code: "news.review",
    module: "news",
    description: "Review and approve news translations"
  },
  {
    code: "news.publish",
    module: "news",
    description: "Publish and unpublish news translations"
  }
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

    const permissionCodes = newsPermissions.map((item) => item.code);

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
        "News permissions are already assigned to branch roles. Review those assignments before proceeding."
      );
    }

    for (const item of newsPermissions) {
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
            code: {
              in: newsPermissions.map((item) => item.code)
            }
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

  const expectedCodes = newsPermissions
    .map((item) => item.code)
    .sort();

  if (
    verification?.scope !== "GLOBAL" ||
    JSON.stringify(assignedCodes) !== JSON.stringify(expectedCodes)
  ) {
    throw new Error("Post-setup verification failed.");
  }

  console.log("News permission verification passed.");
  console.log(JSON.stringify(verification, null, 2));
}

main()
  .catch((error) => {
    console.error("\nNews permission setup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
