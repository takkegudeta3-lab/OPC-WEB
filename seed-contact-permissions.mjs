import "dotenv/config";
import { prisma } from "./backend/db.js";

const contactPermissions = [
  {
    code: "contact-messages.read",
    module: "contact-messages",
    description: "View and read public contact messages"
  },
  {
    code: "contact-messages.update",
    module: "contact-messages",
    description: "Update contact message status"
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

    const branchRoles = await tx.role.findMany({
      where: {
  scope: "BRANCH"
},
      select: {
        id: true,
        code: true,
        permissions: {
          where: {
            permission: {
              code: {
                in: contactPermissions.map((item) => item.code)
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

    const branchRoleConflicts = branchRoles.filter(
      (role) => role.permissions.length > 0
    );

    if (branchRoleConflicts.length > 0) {
      throw new Error(
        "Contact permissions are already assigned to branch roles. " +
        "Review those assignments before proceeding."
      );
    }

    for (const item of contactPermissions) {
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

    console.log("Permission setup completed inside transaction.");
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
              in: contactPermissions.map((item) => item.code)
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

  console.log("\nVERIFICATION:");
  console.log(JSON.stringify(verification, null, 2));
}

main()
  .catch((error) => {
    console.error("\nPermission setup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });