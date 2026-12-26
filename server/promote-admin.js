import "dotenv/config";
import prisma from "./config/db.js";

try {
  const user = await prisma.user.update({
    where: { email: "fan1@example.com" },
    data: { role: "ADMIN" },
    select: {
      id: true,
      email: true,
      role: true,
    },
  });

  console.log(user);
} catch (error) {
  console.error(error);
} finally {
  await prisma.$disconnect();
}