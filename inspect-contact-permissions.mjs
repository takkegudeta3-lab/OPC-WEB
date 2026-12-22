
import "dotenv/config";
import { prisma } from "./backend/db.js";

try {
  const permissions = await prisma.permission.findMany({
    where: {
      code: {
        in: [
          "contact-messages.read",
          "contact-messages.update"
        ]
      }
    },
    select: {
      id: true,
      code: true,
      module: true,
      description: true,
      roles: {
        select: {
          role: {
            select: {
              code: true,
              scope: true,
              isActive: true
            }
          }
        }
      }
    }
  });

  const systemAdmin = await prisma.role.findUnique({
    where: { code: "SYSTEM_ADMIN" },
    select: {
      id: true,
      code: true,
      scope: true,
      isSystemRole: true,
      isActive: true,
      permissions: {
        select: {
          permission: {
            select: {
              code: true
            }
          }
        }
      }
    }
  });

  console.log("\nCONTACT PERMISSIONS:");
  console.log(JSON.stringify(permissions, null, 2));

  console.log("\nSYSTEM ADMIN:");
  console.log(JSON.stringify(systemAdmin, null, 2));
} catch (error) {
  console.error("Inspection failed:", error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
